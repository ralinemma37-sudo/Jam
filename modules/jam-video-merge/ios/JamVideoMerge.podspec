require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'JamVideoMerge'
  s.version        = package['version']
  s.summary        = 'Merge video clips for Jam camera flip'
  s.description    = 'Merge video clips for Jam camera flip'
  s.license        = 'MIT'
  s.author         = 'Jam'
  s.homepage       = 'https://github.com/jam'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true
  s.source_files   = '**/*.swift'

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
