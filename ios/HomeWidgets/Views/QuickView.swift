import SwiftUI

/// 4. Anotar. Writing down an expense without opening the app: a pocket, a usual one, or a whole keypad.
struct QuickView: View {
    @Environment(\.look) private var look
    @Environment(\.touched) private var touched
    var s: Snap, size: Size
    /// What the keypad has so far, and the pocket it goes to.
    var typed = "", into: String? = nil, saved: String? = nil

    var body: some View {
        switch size {
        case .small: small
        case .medium: medium
        case .large: pad(full: false)
        case .full: pad(full: true)
        }
    }

    private var small: some View {
        let ps = Array(s.pockets.prefix(3))
        return VStack(spacing: 7) {
            ForEach(0..<2, id: \.self) { r in
                HStack(spacing: 7) {
                    ForEach(0..<2, id: \.self) { c in
                        let i = r * 2 + c
                        if i < ps.count { Tap(.open("add:\(ps[i].id)")) { block(ps[i].icon, ps[i].name, look.vivid(ps[i].hue), look.onVivid(ps[i].hue)) } }
                        else if i == ps.count || i == 3 { Tap(.open("add")) { block("pk:plus", s.t("Another", "Otro"), look.mono ? .white.opacity(0.24) : look.band, .white) } }
                        else { Color.clear }
                    }
                }
            }
        }.padding(9).background(look.page)
    }
    private func block(_ icon: String, _ name: String, _ bg: Color, _ fg: Color) -> some View {
        VStack(spacing: 5) { Icon(icon, 27, fg); Text(name).jak(11, .bold, fg).lineLimit(1).minimumScaleFactor(0.7) }
            .padding(5).frame(maxWidth: .infinity, maxHeight: .infinity).background(bg, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func often(_ o: Snap.Often) -> some View {
        Tap(.often(o.id)) {
            VStack(alignment: .leading, spacing: 1) {
                HStack(alignment: .top) { Icon(o.icon, 19, look.onVivid(o.hue)); Spacer(minLength: 0); if saved == o.id { Icon("pk:check", 15, look.onVivid(o.hue)) } else { Icon("pk:plus", 13, look.onVivid(o.hue).opacity(0.7)) } }
                Spacer(minLength: 2)
                Text(o.name).jak(11.5, .semi, look.onVivid(o.hue)).lineLimit(1).minimumScaleFactor(0.75)
                Money(o.amt, 14, .heavy, look.onVivid(o.hue))
            }.padding(.horizontal, 10).padding(.vertical, 8).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .background(look.vivid(o.hue), in: RoundedRectangle(cornerRadius: 17, style: .continuous))
        }
    }

    private var medium: some View {
        let o = Array(s.quick.often.prefix(6))
        return Group {
            if o.count < 3 { HStack(spacing: 7) { ForEach(s.pockets.prefix(3)) { p in Tap(.open("add:\(p.id)")) { block(p.icon, p.name, look.vivid(p.hue), look.onVivid(p.hue)) } }; Tap(.open("add")) { block("pk:plus", s.t("Another", "Otro"), look.mono ? .white.opacity(0.24) : look.band, .white) } } }
            else { VStack(spacing: 7) { ForEach(0..<(o.count > 3 ? 2 : 1), id: \.self) { r in HStack(spacing: 7) { ForEach(o.dropFirst(r * 3).prefix(3)) { often($0) } } } } }
        }.padding(9).background(look.page)
    }

    private func pad(full: Bool) -> some View {
        let ps = Array(s.pockets.prefix(5)), at = into ?? ps.first?.id
        return VStack(spacing: 10) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(s.quick.symbol).jak(26, .bold, look.ink3)
                Text(typed.isEmpty ? "0" : typed).jak(46, .heavy, typed.isEmpty ? look.ink3.opacity(0.6) : look.ink).lineLimit(1).minimumScaleFactor(0.5)
                Spacer(minLength: 0)
                if typed.isEmpty, touched.expenses > 0 {
                    HStack(spacing: 5) { Icon("pk:check", 15, look.brand); Text(touched.expenses == 1 ? s.t("1 saved", "1 anotado") : s.t("\(touched.expenses) saved", "\(touched.expenses) anotados")).jak(12.5, .bold, look.brand).lineLimit(1) }
                        .padding(.horizontal, 12).padding(.vertical, 8).background(look.brandTint, in: Capsule())
                } else if let p = ps.first(where: { $0.id == at }) { VStack(alignment: .trailing, spacing: 0) { Text(p.name).jak(12.5, .bold, look.onSoft(p.hue)); Text(s.t("\(p.left) left", "quedan \(p.left)")).jak(11, .semi, look.onSoft(p.hue)) }.lineLimit(1).padding(.horizontal, 12).padding(.vertical, 6).background(look.soft(p.hue), in: RoundedRectangle(cornerRadius: 14, style: .continuous)).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 9 } }
            }.frame(height: 50)
            HStack(spacing: 8) {
                ForEach(ps) { p in
                    Tap(.into(p.id)) {
                        Icon(p.icon, 22, p.id == at ? look.onVivid(p.hue) : look.onSoft(p.hue)).frame(maxWidth: .infinity).frame(height: 44)
                            .background(p.id == at ? look.vivid(p.hue) : look.soft(p.hue), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                            .overlay { if p.id == at { RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(look.onVivid(p.hue).opacity(look.night ? 0 : 0.55), lineWidth: 2) } }
                    }
                }
            }
            HStack(spacing: 8) {
                VStack(spacing: 8) {
                    ForEach([["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], [s.quick.cents ? s.quick.dec : "000", "0", "del"]], id: \.self) { row in
                        HStack(spacing: 8) { ForEach(row, id: \.self) { key($0) } }
                    }
                }
                Tap(.save) {
                    VStack(spacing: 6) { Icon("pk:check", 28, .white); Text(s.t("Save", "Guardar")).jak(12.5, .bold, .white) }
                        .frame(width: 74).frame(maxHeight: .infinity).background(look.mono ? .white.opacity(0.3) : look.band.opacity(typed.isEmpty ? 0.45 : 1), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                }
            }
            if full {
                HStack(spacing: 7) { ForEach(s.quick.often.prefix(3)) { often($0) } }.frame(height: 76)
                VStack(spacing: 0) {
                    ForEach(Array(s.quick.last.prefix(3).enumerated()), id: \.element.id) { i, r in
                        if i > 0 { Hair() }
                        HStack(spacing: 10) {
                            Icon(r.icon, 17, look.onSoft(r.hue)).frame(width: 30, height: 30).background(look.soft(r.hue), in: Circle())
                            VStack(alignment: .leading, spacing: 0) { Text(r.name).jak(13, .bold, look.ink).lineLimit(1); Text(r.sub).jak(11, .semi, look.ink3).lineLimit(1) }
                            Spacer(minLength: 6)
                            Money(r.amt, 13.5, .heavy, look.ink)
                        }.frame(height: 42)
                    }
                }
            }
        }.padding(16).background(look.page)
    }
    private func key(_ k: String) -> some View {
        Tap(.key(k)) {
            Group { if k == "del" { Icon("pk:back", 22, look.ink) } else { Text(k).jak(k.count > 1 ? 17 : 22, .bold, look.ink) } }
                .frame(maxWidth: .infinity, maxHeight: .infinity).background(look.sunk, in: RoundedRectangle(cornerRadius: 15, style: .continuous))
        }
    }
}
