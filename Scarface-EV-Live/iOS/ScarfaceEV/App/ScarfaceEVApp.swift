import SwiftUI
import FirebaseCore

@main
struct ScarfaceEVApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var delegate
    @StateObject private var authService: AuthService

    init() {
        FirebaseApp.configure()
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
