import CoreText
import SwiftUI

@main
struct PocketsApp: App {
    @State private var page = Page()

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
                .overlay { if !page.ready { Color("Launch").overlay { Image("Coin") } } }
                .ignoresSafeArea()
                .background(Color.cobalt.ignoresSafeArea())
        }
        #if os(macOS)
        .defaultSize(width: 402, height: 874)
        .windowStyle(.hiddenTitleBar)
        #endif
    }
}
