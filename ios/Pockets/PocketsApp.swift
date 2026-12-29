import SwiftUI

@main
struct PocketsApp: App {
    @State private var page = Page()

    var body: some Scene {
        WindowGroup {
            // POCKETS itself, edge to edge, with Apple's glass bar over it.
            PageView(page: page)
                .overlay(alignment: .topLeading) { if let bar = page.bar, bar.show { GlassBar(bar: bar, tap: page.tap) } }
                .ignoresSafeArea()
                .background(Color(red: 47 / 255, green: 79 / 255, blue: 224 / 255).ignoresSafeArea())
        }
        #if os(macOS)
        .defaultSize(width: 402, height: 874)
        .windowStyle(.hiddenTitleBar)
        #endif
    }
}
