Pod::Spec.new do |s|
  s.name         = "RevFoxExampleHarness"
  s.version      = "0.0.1"
  s.summary      = "Native helpers for the RevFox React Native example app."
  s.homepage     = "https://github.com/revfox-dev/revfox-react-native"
  s.license      = "MIT"
  s.authors      = "The RevFox Authors"
  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :path => "." }
  s.source_files = "ios/**/*.{h,m,mm}"
  s.private_header_files = "ios/**/*.h"

  install_modules_dependencies(s)
end
