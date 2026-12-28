import SwiftUI

@main
struct ScarfaceEVApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @StateObject private var authService: AuthService

    init() {
        _authService = StateObject(wrappedValue: AuthService())
    }
    @StateObject private var locationService = LocationService()
    
    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(authService)
                .environmentObject(locationService)
        }
    }
}
