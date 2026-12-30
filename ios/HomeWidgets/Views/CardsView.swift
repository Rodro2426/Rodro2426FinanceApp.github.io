import SwiftUI

/// 6. Tarjetas. The card itself, with the only two things you need from it: how much, and before when.
struct CardsView: View {
    @Environment(\.look) private var look
    var s: Snap, size: Size

    var body: some View {
        if s.cards.isEmpty { Nothing(icon: "pk:card", title: s.t("No credit cards", "Sin tarjetas de crédito"), text: s.t("Add one and see what to pay and when.", "Agrega una y mira qué pagar y cuándo."), size: size).background(look.page) } else {
            switch size {
            case .small: plastic(s.cards[0], compact: true, corner: 0)
            case .medium: medium(s.cards[0])
            case .large: large
            case .full: full
            }
        }
    }

    private func plastic(_ c: Snap.Card, compact: Bool, corner: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Chip().frame(width: 25, height: 19)
                Text(c.name).jak(13, .bold, .white).lineLimit(1).minimumScaleFactor(0.7)
                Spacer(minLength: 0)
            }
            Spacer(minLength: 0)
            Text(c.clear ? s.t("Nothing to pay", "Nada por pagar") : s.t("Pay", "Paga")).jak(12, .semi, .white.opacity(0.9))
            Money(c.clear ? c.owes : c.pay, compact ? 29 : 26, .heavy, .white)
            Text(c.clear ? c.to : c.due).jak(12, .semi, .white.opacity(0.92)).lineLimit(1).minimumScaleFactor(0.75)
        }
        .padding(compact ? 16 : 15).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background { Plastic(hue: c.hue) }.clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
    }

    private func due(_ c: Snap.Card) -> some View {
        Pill(text: c.dueIn, fg: c.late ? (look.mono ? .white : .white) : c.soon ? look.red : look.brand, bg: c.late ? (look.mono ? .white.opacity(0.3) : Look.hex(0xd4301a)) : c.soon ? look.redTint : look.brandTint)
    }

    private func medium(_ c: Snap.Card) -> some View {
        HStack(spacing: 16) {
            plastic(c, compact: false, corner: 16).frame(width: 186)
            VStack(alignment: .leading, spacing: 0) {
                due(c)
                Spacer(minLength: 0)
                Text(s.t("Next bill so far", "Va para la próxima")).jak(11.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.7)
                Money(c.later, 17, .heavy, look.ink)
                Spacer(minLength: 0)
                Level(share: c.used, fill: look.mono ? .white : look.deep(c.hue), track: look.sunk, h: 6)
                Text(c.free).jak(11.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.7).padding(.top, 5)
            }.padding(.vertical, 2)
        }.padding(16).background(look.page)
    }

    /// The cards one behind the other, like in a wallet: the first to pay in front, the rest by their top edge.
    private func stack(_ cs: [Snap.Card], front: CGFloat, step: CGFloat) -> some View {
        ZStack(alignment: .top) {
            ForEach(Array(cs.enumerated().reversed()), id: \.element.id) { i, c in
                let k = cs.count - 1 - i
                Group {
                    // See-through Home Screen: the ones behind stop where the next begins, or they'd show through it.
                    if i == 0 { plastic(c, compact: true, corner: 20) } else if look.mono {
                        VStack(spacing: 0) { HStack(spacing: 8) { Text(c.name).jak(13, .bold, .white).lineLimit(1); Spacer(minLength: 6); Money(c.clear ? c.owes : c.pay, 15, .heavy, .white) }.padding(.horizontal, 16).frame(height: step - 5).background(look.deep(c.hue), in: RoundedRectangle(cornerRadius: 16, style: .continuous)); Spacer(minLength: 0) }
                    } else {
                        VStack { HStack(spacing: 8) { Chip().frame(width: 22, height: 17); Text(c.name).jak(13, .bold, .white).lineLimit(1); Spacer(minLength: 6); Money(c.clear ? c.owes : c.pay, 15, .heavy, .white) }.frame(height: step - 4); Spacer(minLength: 0) }
                            .padding(.horizontal, 16).background { Plastic(hue: c.hue) }.clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    }
                }.frame(height: front).padding(.horizontal, CGFloat(i) * 9).offset(y: CGFloat(k) * step)
            }
        }.frame(height: front + CGFloat(cs.count - 1) * step, alignment: .top)
    }

    /// From the cutoff to the day it's due, with today on it.
    private func cycle(_ c: Snap.Card, name: Bool) -> some View {
        VStack(spacing: 6) {
            if name { HStack { Text(c.name).jak(13.5, .bold, look.ink).lineLimit(1); Spacer(minLength: 6); Text(c.free).jak(11.5, .semi, look.ink3).lineLimit(1).minimumScaleFactor(0.7); due(c) } }
            GeometryReader { g in
                let x = 8 + (g.size.width - 16) * min(1, max(0, c.at)), tone = look.mono ? Color.white : c.late || c.soon ? look.red : look.night ? look.onSoft(c.hue) : look.deep(c.hue)
                ZStack(alignment: .leading) {
                    Capsule().fill(look.sunk).frame(height: 8)
                    Capsule().fill(tone).frame(width: x, height: 8)
                    Circle().fill(look.page).overlay { Circle().strokeBorder(look.line, lineWidth: 3) }.frame(width: 14, height: 14).position(x: g.size.width - 7, y: 9)
                    Circle().fill(tone).overlay { Circle().strokeBorder(look.mono ? .clear : look.page, lineWidth: 3) }.frame(width: 20, height: 20).position(x: x, y: 9)
                }.frame(maxHeight: .infinity)
            }.frame(height: 18)
            HStack { Text(c.from).jak(11.5, .semi, look.ink3); Spacer(); Text(c.to).jak(11.5, .bold, c.soon || c.late ? look.red : look.ink2) }.lineLimit(1).minimumScaleFactor(0.7)
        }
    }

    private var large: some View {
        let cs = Array(s.cards.prefix(3))
        return VStack(spacing: 14) {
            Head(title: s.t("Your cards", "Tus tarjetas"), right: s.cards.count > 3 ? s.t("\(s.cards.count) cards", "\(s.cards.count) tarjetas") : nil)
            stack(cs, front: cs.count == 3 ? 158 : 176, step: 42)
            Spacer(minLength: 0)
            cycle(cs[0], name: false)
        }.padding(16).background(look.page)
    }
    private var full: some View {
        let cs = Array(s.cards.prefix(3))
        return VStack(spacing: 16) {
            Head(title: s.t("Your cards", "Tus tarjetas"), right: s.t("from cutoff to due date", "del corte al pago"))
            stack(cs, front: 176, step: 44)
            Spacer(minLength: 0)
            ForEach(cs) { c in Tap(.open("card/\(c.id)")) { cycle(c, name: true) } }
        }.padding(16).background(look.page)
    }

    struct Plastic: View {
        @Environment(\.look) private var look
        var hue: Double
        var body: some View {
            look.deep(hue).overlay { if !look.mono { GeometryReader { g in Ghost(height: g.size.width * 0.95).position(x: g.size.width * 0.86, y: g.size.height * 0.52) } } }.clipped()
        }
    }
    struct Chip: View {
        var body: some View {
            GeometryReader { g in
                let w = g.size.width, h = g.size.height
                RoundedRectangle(cornerRadius: h * 0.28, style: .continuous).fill(.white.opacity(0.9))
                Path { p in
                    p.move(to: CGPoint(x: w * 0.36, y: 0)); p.addLine(to: CGPoint(x: w * 0.36, y: h)); p.move(to: CGPoint(x: w * 0.64, y: 0)); p.addLine(to: CGPoint(x: w * 0.64, y: h))
                    p.move(to: CGPoint(x: 0, y: h / 2)); p.addLine(to: CGPoint(x: w * 0.36, y: h / 2)); p.move(to: CGPoint(x: w * 0.64, y: h / 2)); p.addLine(to: CGPoint(x: w, y: h / 2))
                }.stroke(.black.opacity(0.28), lineWidth: 1)
            }
        }
    }
}
