require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "RevFoxReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.description  = <<-DESC
                   Bridges the RevFox iOS SDK to React Native. RevFox wraps StoreKit 2,
                   reports transactions to a RevFox backend you run yourself, and tells
                   you what each customer is entitled to.
                   DESC
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  # RevFox is StoreKit 2 only, and React Native already needs iOS 15.1 or later.
  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/revfox-dev/revfox-react-native.git", :tag => "v#{s.version}" }

  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.private_header_files = "ios/**/*.h"
  s.swift_version = "5.0"
  # The module's Objective-C++ imports the Swift bridge's generated header.
  s.pod_target_xcconfig = { "DEFINES_MODULE" => "YES" }

  # The RevFox iOS SDK, from its Swift package: CocoaPods trunk no longer takes
  # new pods. React Native adds the package to the Pods project on install.
  spm_dependency(s,
    url: "https://github.com/revfox-dev/revfox-ios.git",
    requirement: { kind: "upToNextMinorVersion", minimumVersion: "0.1.0" },
    products: ["RevFox"]
  )

  install_modules_dependencies(s)
end
