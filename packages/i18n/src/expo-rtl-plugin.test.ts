const {
  transformAppDelegate,
  transformMainApplication,
} = require('../expo-rtl-plugin')

const SAMPLE_SWIFT = `internal import Expo
import React
import ReactAppDependencyProvider

@main
class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = ExpoReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
`

const SAMPLE_KOTLIN = `package com.hawaleak.business

import android.app.Application
import android.content.res.Configuration

import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint

import expo.modules.ApplicationLifecycleDispatcher
import expo.modules.ExpoReactHostFactory

class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    DefaultNewArchitectureEntryPoint.releaseLevel = ReleaseLevel.STABLE
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`

describe('expo-rtl-plugin', () => {
  it('injects first-launch-only RTL defaults into AppDelegate.swift and is idempotent', () => {
    const once = transformAppDelegate(SAMPLE_SWIFT)
    expect(once).toContain('UserDefaults.standard.object(forKey: "RCTI18nUtil_forceRTL") == nil')
    expect(once).toContain('RCTI18nUtil.sharedInstance().allowRTL(true)')
    expect(once).toContain('RCTI18nUtil.sharedInstance().forceRTL(true)')
    expect(once.indexOf('RCTI18nUtil_forceRTL')).toBeLessThan(
      once.indexOf('factory.startReactNative('),
    )
    expect(transformAppDelegate(once)).toBe(once)
  })

  it('injects I18nUtil import and first-launch-only RTL defaults into MainApplication.kt and is idempotent', () => {
    const once = transformMainApplication(SAMPLE_KOTLIN)
    expect(once).toContain('import com.facebook.react.modules.i18nmanager.I18nUtil')
    expect(once).toContain(
      'getSharedPreferences("com.facebook.react.modules.i18nmanager.I18nUtil", MODE_PRIVATE)',
    )
    expect(once).toContain('if (!i18nPrefs.contains("RCTI18nUtil_forceRTL"))')
    expect(once).toContain('I18nUtil.instance.allowRTL(this, true)')
    expect(once).toContain('I18nUtil.instance.forceRTL(this, true)')
    expect(once.indexOf('RCTI18nUtil_forceRTL')).toBeLessThan(once.indexOf('loadReactNative(this)'))
    expect(transformMainApplication(once)).toBe(once)
  })
})
