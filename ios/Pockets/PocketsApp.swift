import CoreText
import SwiftUI

@main
struct PocketsApp: App {
    @State private var page = Page.shared
    @Environment(\.scenePhase) private var phase

    /// While the page loads, and with the lock on, whenever POCKETS isn't in front (the app switcher keeps a picture of it).
    private var covered: Bool {
        #if os(iOS)
        if page.locks, phase == .background || phase == .inactive && !page.phone.asking { return true }
        #endif
        return !page.ready
    }

    init() {
        // The page's letters, for what Apple's glass writes.
        let font = Bundle.main.resourceURL!.appending(path: "web/fonts/jakarta-latin.woff2")
        CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil)
    }

    var body: some Scene {
        WindowGroup {
            // POCKETS itself, edge to edge, with Apple's glass over it.
            PageView(page: page)
                .overlay(alignment: .topLeading) { if let bar = page.bar { Glass(page: page, bar: bar) } }
                .overlay(alignment: .topLeading) { if let start = page.start { StartGlass(page: page, start: start) } }
                .overlay { if covered { Color("Launch").overlay { Image("Splash") } } }
                .ignoresSafeArea()
                .background(Color.cobalt.ignoresSafeArea())
        }
        #if os(macOS)
        .defaultSize(width: 402, height: 874)
        .windowStyle(.hiddenTitleBar)
        #endif
    }
}
