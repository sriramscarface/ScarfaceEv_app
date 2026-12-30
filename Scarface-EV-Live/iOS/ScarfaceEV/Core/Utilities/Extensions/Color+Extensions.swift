import SwiftUI

extension Color {
    static let theme = ColorTheme()
    
    struct ColorTheme {
        let primary = Color(red: 0.000, green: 0.831, blue: 0.784)
        let secondary = Color(red: 0.580, green: 0.639, blue: 0.722)
        let success = Color(red: 0.000, green: 1.000, blue: 0.533)
        let warning = Color(red: 1.000, green: 0.784, blue: 0.341)
        let error = Color(red: 1.000, green: 0.420, blue: 0.420)
        let reserved = Color(red: 0.518, green: 0.773, blue: 1.000)
        let ultraFast = Color(red: 0.784, green: 0.659, blue: 1.000)
        let background = Color(red: 0.031, green: 0.051, blue: 0.071)
        let cardBackground = Color(red: 0.078, green: 0.118, blue: 0.157)
    }
}
