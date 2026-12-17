#include <node_api.h>
#include <ApplicationServices/ApplicationServices.h>
#import <AppKit/AppKit.h>
#include <unistd.h>

// The event tap lives on Electron's main run loop. Only the bound chord's
// transitions cross into JS, never the user's other keystrokes.
static CFMachPortRef tap;
static CFRunLoopSourceRef source;
static napi_threadsafe_function callback;
static int keys[3], count, muted = -1;
static bool held[3], active;
static bool spaceEnabled, spaceTalking, spaceConsumed;
static CGEventRef pendingSpace;
static pid_t spacePID;
static unsigned spaceGeneration;
static char spaceStart, spaceStop;

static void dropSpace(void) {
    if (pendingSpace) CFRelease(pendingSpace);
    pendingSpace=NULL;
    spaceGeneration++;
}
static void endSpace(void) {
    dropSpace();
    if (spaceTalking) napi_call_threadsafe_function(callback,&spaceStop,napi_tsfn_nonblocking);
    spaceTalking=spaceConsumed=false;
}
static napi_value enableSpace(napi_env env,napi_callback_info info) {
    napi_value arg;
    size_t argc=1;
    napi_get_cb_info(env,info,&argc,&arg,NULL,NULL);
    napi_get_value_bool(env,arg,&spaceEnabled);
    if (!spaceEnabled && pendingSpace) dropSpace();
    return NULL;
}

// Delay only a bare Space. Replay its original key-down before the next
// event on a quick tap or overlapping typing, preserving keyboard order.
static bool handleSpace(CGEventTapProxy proxy, CGEventType type, CGEventRef e, int code) {
    bool repeat=type==kCGEventKeyDown && CGEventGetIntegerValueField(e,kCGKeyboardEventAutorepeat);
    if (pendingSpace && !(code==49 && repeat)) {
        if (NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier==spacePID) {
            CGEventTapPostEvent(proxy,pendingSpace);
            spaceConsumed=false;
        }
        dropSpace();
    }
    if (code!=49) return false;
    if (spaceConsumed) {
        if (type==kCGEventKeyUp) endSpace();
        return true;
    }
    CGEventFlags mods=kCGEventFlagMaskCommand|kCGEventFlagMaskControl|kCGEventFlagMaskAlternate|
                      kCGEventFlagMaskShift|kCGEventFlagMaskSecondaryFn;
    if (!spaceEnabled || active || type!=kCGEventKeyDown || repeat ||
        (CGEventGetFlags(e)&mods) || (count==1 && keys[0]==49)) return false;
    spacePID=NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
    if (spacePID<=0 || spacePID==getpid()) return false;
    pendingSpace=CGEventCreateCopy(e);
    if (!pendingSpace) return false;
    spaceConsumed=true;
    unsigned generation=++spaceGeneration;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,260*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
        if (generation!=spaceGeneration || !pendingSpace) return;
        dropSpace();
        if (spaceEnabled && NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier==spacePID) {
            spaceTalking=true;
            napi_call_threadsafe_function(callback,&spaceStart,napi_tsfn_nonblocking);
        }
    });
    return true;
}

static void sendState(napi_env env, napi_value fn, void *ctx, void *data) {
    if (!env) return;
    napi_value args[2], receiver;
    napi_get_boolean(env,data && data!=&spaceStop,&args[0]);
    napi_get_boolean(env,data==&spaceStart || data==&spaceStop,&args[1]);
    napi_get_undefined(env, &receiver);
    napi_call_function(env, receiver, fn, 2, args, NULL);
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
        endSpace();
        transition(false);
        CGEventTapEnable(tap, true);
        return e;
    }
    if (CGEventGetIntegerValueField(e,kCGEventSourceUserData)==0x56464c57) return e;
    int code = CGEventGetIntegerValueField(e,kCGKeyboardEventKeycode);
    if (handleSpace(proxy,type,e,code)) return NULL;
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
    endSpace();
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
            napi_create_string_utf8(env,"VoklFlow talk key",NAPI_AUTO_LENGTH,&label);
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
        CGEventSetFlags(e,code==36||!down?0:kCGEventFlagMaskCommand);
        CGEventSetIntegerValueField(e,kCGEventSourceUserData,0x56464c57);
        CGEventPost(kCGHIDEventTap,e);
        CFRelease(e);
    }
    return NULL;
}


// Electron panels can activate their process even with focusable:false.
// Keep only the last external app, never its contents or a list of apps.
static NSRunningApplication *previousApp;
static id activationObserver;
static void rememberApp(NSRunningApplication *app) {
    if (!app || app.processIdentifier==getpid() || app==previousApp) return;
    [previousApp release];
    previousApp=[app retain];
}
static void stopObserving(void *unused) {
    [NSWorkspace.sharedWorkspace.notificationCenter removeObserver:activationObserver];
    [previousApp release];
    previousApp=nil;
}
static napi_value returnToEditor(napi_env env,napi_callback_info info) {
    NSRunningApplication *front=NSWorkspace.sharedWorkspace.frontmostApplication;
    pid_t expected=front.processIdentifier;
    if (expected==getpid()) {
        expected=0;
        if (previousApp && !previousApp.terminated &&
            [previousApp activateWithOptions:NSApplicationActivateIgnoringOtherApps])
            expected=previousApp.processIdentifier;
    }
    napi_value result;
    napi_create_int32(env,expected,&result);
    return result;
}
static napi_value frontPID(napi_env env,napi_callback_info info) {
    napi_value result;
    napi_create_int32(env,NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier,&result);
    return result;
}
static pid_t targetPID;
static AXUIElementRef targetWindow, targetField;
static AXUIElementRef attribute(AXUIElementRef item, CFStringRef name) {
    CFTypeRef value = NULL;
    if (!item || AXUIElementCopyAttributeValue(item,name,&value) != kAXErrorSuccess) return NULL;
    return (AXUIElementRef)value;
}
static napi_value destination(napi_env env,napi_callback_info info) {
    napi_value arg, result;
    size_t argc=1;
    bool capture=false;
    napi_get_cb_info(env,info,&argc,&arg,NULL,NULL);
    if (argc) napi_get_value_bool(env,arg,&capture);
    pid_t pid=NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier;
    bool external=pid>0 && pid!=getpid() && AXIsProcessTrusted();
    AXUIElementRef app=external ? AXUIElementCreateApplication(pid) : NULL;
    if (app) AXUIElementSetMessagingTimeout(app,0.15);
    AXUIElementRef window=attribute(app,kAXFocusedWindowAttribute);
    AXUIElementRef field=attribute(app,kAXFocusedUIElementAttribute);
    CFTypeRef subrole=attribute(field,kAXSubroleAttribute);
    bool safe=external && !(subrole && CFEqual(subrole,kAXSecureTextFieldSubrole));
    if (subrole) CFRelease(subrole);
    if (app) CFRelease(app);
    if (capture) {
        if (targetWindow) CFRelease(targetWindow);
        if (targetField) CFRelease(targetField);
        targetPID=safe ? pid : 0;
        targetWindow=window;
        targetField=field;
    } else {
        safe=safe && targetPID==pid &&
            (!targetWindow || (window && CFEqual(window,targetWindow))) &&
            (!targetField || (field && CFEqual(field,targetField)));
        if (window) CFRelease(window);
        if (field) CFRelease(field);
    }
    napi_get_boolean(env,safe,&result);
    return result;
}
static napi_value modifiers(napi_env env,napi_callback_info info) {
    napi_value result;
    CGEventFlags mask=kCGEventFlagMaskControl|kCGEventFlagMaskAlternate|kCGEventFlagMaskCommand|kCGEventFlagMaskShift;
    napi_get_boolean(env,(CGEventSourceFlagsState(kCGEventSourceStateHIDSystemState)&mask)!=0,&result);
    return result;
}

static napi_value init(napi_env env,napi_value exports) {
    rememberApp(NSWorkspace.sharedWorkspace.frontmostApplication);
    activationObserver=[NSWorkspace.sharedWorkspace.notificationCenter
        addObserverForName:NSWorkspaceDidActivateApplicationNotification object:nil
        queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *note) {
            rememberApp(note.userInfo[NSWorkspaceApplicationKey]);
        }];
    napi_add_env_cleanup_hook(env,stopObserving,NULL);
    napi_property_descriptor props[]={{"enableSpace",NULL,enableSpace},{"returnToEditor",NULL,returnToEditor},{"frontPID",NULL,frontPID},{"watch",NULL,watch},{"press",NULL,press},{"destination",NULL,destination},{"modifiers",NULL,modifiers}};
    napi_define_properties(env,exports,sizeof(props)/sizeof(props[0]),props);
    napi_add_env_cleanup_hook(env,clear,NULL);
    return exports;
}
NAPI_MODULE(keys,init)
