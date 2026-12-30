// Draws every widget in every size on a Mac, so they can be looked at without an iPhone (.github/workflows/widgets.yml).
// Not part of the app. usage: draw <fonts dir> <out dir> <name=snapshot.json>...
import SwiftUI
import CoreText
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
for f in try FileManager.default.contentsOfDirectory(atPath: args[1]) where f.hasSuffix(".ttf") { CTFontManagerRegisterFontsForURL(URL(fileURLWithPath: args[1] + "/" + f) as CFURL, .process, nil) }
let box: [Size: CGSize] = [.small: CGSize(width: 170, height: 170), .medium: CGSize(width: 364, height: 170), .large: CGSize(width: 364, height: 382), .full: CGSize(width: 364, height: 594)]
MainActor.assumeIsolated {
    var drawn = 0
    for a in args.dropFirst(3) {
        let p = a.split(separator: "=", maxSplits: 1).map(String.init)
        let s: Snap
        do { s = try JSONDecoder().decode(Snap.self, from: Data(contentsOf: URL(fileURLWithPath: p[1]))) } catch { print("::error::\(p[0]): \(error)"); exit(1) }
        for k in Kind.allCases { for z in Size.allCases { for (tone, look) in [("day", Look()), ("night", Look(night: true)), ("clear", Look(night: true, mono: true))] {
            if tone == "clear" && p[0] != "es" { continue }
            let b = box[z]!
            let v = k.view(s, z, typed: s.quick.often.isEmpty ? "" : s.quick.cents ? "18.50" : "18.500", into: s.pockets.dropFirst().first?.id)
                .frame(width: b.width, height: b.height).environment(\.look, look).environment(\.colorScheme, look.night ? .dark : .light)
                .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
            let r = ImageRenderer(content: v); r.scale = 2; r.isOpaque = false
            guard let i = r.cgImage, let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "\(args[2])/\(p[0])-\(k.rawValue)-\(z.rawValue)-\(tone).png") as CFURL, UTType.png.identifier as CFString, 1, nil) else { print("::error::\(k) \(z) didn't draw"); continue }
            CGImageDestinationAddImage(d, i, nil); CGImageDestinationFinalize(d); drawn += 1
        } } }
    }
    print("::notice::drawn \(drawn)")
}
