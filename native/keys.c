#include <node_api.h>
#include <ApplicationServices/ApplicationServices.h>

// The event tap lives on Electron's main run loop. Only the bound chord's
// transitions cross into JS, never the user's other keystrokes.
static CFMachPortRef tap;
static CFRunLoopSourceRef source;
static napi_threadsafe_function callback;
static int keys[3], count, muted = -1;
static bool held[3], active;

static void sendState(napi_env env, napi_value fn, void *ctx, void *data) {
    if (!env) return;
    napi_value arg, receiver;
    napi_get_boolean(env, data != NULL, &arg);
    napi_get_undefined(env, &receiver);
    napi_call_function(env, receiver, fn, 1, &arg, NULL);
}
static void transition(bool down) {
    if (down == active) return;
    active = down;
    napi_call_threadsafe_function(callback, down ? &active : NULL, napi_tsfn_nonblocking);
}
static CGEventRef handle(CGEventTapProxy proxy, CGEventType type, CGEventRef e, void *ctx) {
    if (type == kCGEventTapDisabledByTimeout || type == kCGEventTapDisabledByUserInput) {
        memset(held, 0, sizeof held);
        muted = -1;
        transition(false);
        CGEventTapEnable(tap, true);
        return e;
    }
    if (CGEventGetIntegerValueField(e,kCGEventSourceUserData)==0x56464c57) return e;
    int code = CGEventGetIntegerValueField(e,kCGKeyboardEventKeycode);
    bool swallow = code == muted;
    if (swallow && type == kCGEventKeyUp) muted = -1;
    for (int i=0;i<count;i++) {
        if (code != keys[i]) continue;
        if (type == kCGEventKeyDown && CGEventGetIntegerValueField(e,kCGKeyboardEventAutorepeat))
            return swallow ? NULL : e;
        held[i] = type == kCGEventFlagsChanged ?
            CGEventSourceKeyState(kCGEventSourceStateHIDSystemState,code) : type == kCGEventKeyDown;
        bool all = true;
        for (int j=0;j<count;j++) all &= held[j];
        transition(all);
        if (all && type == kCGEventKeyDown) { muted=code; swallow=true; }
    }
    return swallow ? NULL : e;
}
static void clear(void *unused) {
    if (!tap) return;
    CFRunLoopRemoveSource(CFRunLoopGetMain(),source,kCFRunLoopCommonModes);
    CFMachPortInvalidate(tap);
    CFRelease(source);
    CFRelease(tap);
    tap=NULL;
    napi_release_threadsafe_function(callback,napi_tsfn_abort);
    memset(held,0,sizeof held);
    active=false;
    muted=-1;
}
static napi_value watch(napi_env env,napi_callback_info info) {
    clear(NULL);
    napi_value args[2], result, label;
    size_t argc=2;
    napi_get_cb_info(env,info,&argc,args,NULL,NULL);
    uint32_t n=0;
    if (argc==2) napi_get_array_length(env,args[0],&n);
    if (n && n<=3 && AXIsProcessTrusted()) {
        count=n;
        for (int i=0;i<count;i++) {
            napi_value val;
            napi_get_element(env,args[0],i,&val);
            napi_get_value_int32(env,val,&keys[i]);
        }
        CGEventMask mask=CGEventMaskBit(kCGEventKeyDown)|CGEventMaskBit(kCGEventKeyUp)|CGEventMaskBit(kCGEventFlagsChanged);
        tap=CGEventTapCreate(kCGSessionEventTap,kCGHeadInsertEventTap,kCGEventTapOptionDefault,mask,handle,NULL);
        if (tap) {
            napi_create_string_utf8(env,"VolkFlow talk key",NAPI_AUTO_LENGTH,&label);
            napi_create_threadsafe_function(env,args[1],NULL,label,0,1,NULL,NULL,NULL,sendState,&callback);
            source=CFMachPortCreateRunLoopSource(NULL,tap,0);
            CFRunLoopAddSource(CFRunLoopGetMain(),source,kCFRunLoopCommonModes);
            CGEventTapEnable(tap,true);
        }
    }
    napi_get_boolean(env,tap!=NULL,&result);
    return result;
}
static napi_value press(napi_env env,napi_callback_info info) {
    napi_value arg;
    size_t n=1;
    int32_t code=0;
    napi_get_cb_info(env,info,&n,&arg,NULL,NULL);
    napi_get_value_int32(env,arg,&code);
    for(int down=1;down>=0;down--) {
        CGEventRef e=CGEventCreateKeyboardEvent(NULL,code,down);
        CGEventSetFlags(e,code==36?0:kCGEventFlagMaskCommand);
        CGEventSetIntegerValueField(e,kCGEventSourceUserData,0x56464c57);
        CGEventPost(kCGHIDEventTap,e);
        CFRelease(e);
    }
    return NULL;
}
static napi_value init(napi_env env,napi_value exports) {
    napi_property_descriptor props[]={{"watch",NULL,watch},{"press",NULL,press}};
    napi_define_properties(env,exports,2,props);
    napi_add_env_cleanup_hook(env,clear,NULL);
    return exports;
}
NAPI_MODULE(keys,init)
