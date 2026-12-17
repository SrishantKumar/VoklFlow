// Test-only OS mouse click. A DOM click skips the macOS activation change.
#include <node_api.h>
#include <ApplicationServices/ApplicationServices.h>
#include <unistd.h>
#import <AppKit/AppKit.h>

static napi_value click(napi_env env,napi_callback_info info) {
    napi_value args[4];
    size_t n=4;
    int32_t x,y;
    napi_get_cb_info(env,info,&n,args,NULL,NULL);
    if ((n!=2 && n!=4) || napi_get_value_int32(env,args[0],&x)!=napi_ok ||
        napi_get_value_int32(env,args[1],&y)!=napi_ok) {
        napi_throw_type_error(env,NULL,"Expected screen coordinates");
        return NULL;
    }
    AXUIElementRef sys=AXUIElementCreateSystemWide(), element=NULL;
    AXUIElementCopyElementAtPosition(sys,x,y,&element);
    pid_t pid=0;
    if (element) {
        AXUIElementGetPid(element,&pid);
        CFRelease(element);
    }
    CFRelease(sys);
    if (pid!=getpid()) {
        napi_throw_error(env,NULL,"Test panel is obscured");
        return NULL;
    }
    int32_t dx=0,dy=0;
    if (n==4) {
        napi_get_value_int32(env,args[2],&dx);
        napi_get_value_int32(env,args[3],&dy);
    }
    int steps=n==4?10:1;
    for (int i=0;i<=steps;i++) {
        CGEventType type=i==0?kCGEventLeftMouseDown:i==steps?kCGEventLeftMouseUp:kCGEventLeftMouseDragged;
        CGPoint point=CGPointMake(x+dx*i/steps,y+dy*i/steps);
        CGEventRef e=CGEventCreateMouseEvent(NULL,type,point,kCGMouseButtonLeft);
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,i*30*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
            CGEventPost(kCGHIDEventTap,e);
            CFRelease(e);
        });
    }
    return NULL;
}
static napi_value space(napi_env env,napi_callback_info info) {
    napi_value args[2];
    size_t n=2;
    int32_t pid;
    bool down;
    napi_get_cb_info(env,info,&n,args,NULL,NULL);
    if (n!=2 || napi_get_value_int32(env,args[0],&pid)!=napi_ok ||
        napi_get_value_bool(env,args[1],&down)!=napi_ok ||
        NSWorkspace.sharedWorkspace.frontmostApplication.processIdentifier!=pid) {
        napi_throw_error(env,NULL,"Test draft must be active");
        return NULL;
    }
    CGEventRef event=CGEventCreateKeyboardEvent(NULL,49,down);
    CGEventSetFlags(event,0);
    CGEventPost(kCGHIDEventTap,event);
    CFRelease(event);
    return NULL;
}
static napi_value init(napi_env env,napi_value exports) {
    napi_value fn;
    napi_create_function(env,"click",5,click,NULL,&fn);
    napi_set_named_property(env,exports,"click",fn);
    napi_create_function(env,"space",5,space,NULL,&fn);
    napi_set_named_property(env,exports,"space",fn);
    return exports;
}
NAPI_MODULE(click,init)
