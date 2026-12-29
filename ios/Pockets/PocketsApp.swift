import SwiftUI

@main
struct PocketsApp: App {
    @State private var store = Store()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(.accent)
                .onChange(of: phase) { _, now in if now == .active { store.reload() } }
        }
        #if os(macOS)
        .defaultSize(width: 402, height: 874)
        #endif
    }
}
