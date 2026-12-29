import SwiftUI

extension Color {
    static let theme = ColorTheme()
    
    struct ColorTheme {
        let primary = Color(red: 0.208, green: 0.937, blue: 0.471)
        let secondary = Color(red: 0.639, green: 0.682, blue: 0.655)
        let success = Color(red: 0.208, green: 0.937, blue: 0.471)
        let warning = Color(red: 1.000, green: 0.784, blue: 0.341)
        let error = Color(red: 1.000, green: 0.420, blue: 0.420)
        let reserved = Color(red: 0.518, green: 0.773, blue: 1.000)
        let ultraFast = Color(red: 0.784, green: 0.659, blue: 1.000)
        let background = Color(red: 0.051, green: 0.071, blue: 0.063)
        let cardBackground = Color(red: 0.090, green: 0.118, blue: 0.102)
    }
}
