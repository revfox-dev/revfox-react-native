#import <RevFoxReactNativeSpec/RevFoxReactNativeSpec.h>

/// The `RevFoxReactNative` Turbo Module. It conforms to the codegen spec and
/// hands every call to `RevFoxBridge`, in Swift, which wraps the RevFox iOS SDK.
@interface RevFoxReactNative : NativeRevFoxReactNativeSpecBase <NativeRevFoxReactNativeSpec>

@end
