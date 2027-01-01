#if os(iOS)
import Foundation
import FoundationModels

/// Apple's own AI, on the phone: free, private and without internet. The page writes the instructions and the shape of the
/// answer (app/src/lib/ask.ts), so another model can take its place without touching this.
@MainActor
enum Brain {
    /// "ready", or why not: "off" (Apple Intelligence is turned off), "wait" (still downloading), "no" (this phone can't).
    static var state: String {
        switch SystemLanguageModel.default.availability {
        case .available: "ready"
        case .unavailable(.appleIntelligenceNotEnabled): "off"
        case .unavailable(.modelNotReady): "wait"
        default: "no"
        }
    }

    /// Fills in the shape it's given and returns it as JSON.
    static func fill(_ text: String, rules: String, shape: [String: Any]) async throws -> String {
        let schema = try GenerationSchema(root: build(shape, name: "Answer"), dependencies: [])
        return try await session(rules).respond(to: text, schema: schema, options: .init(samplingMode: .greedy, maximumResponseTokens: 700)).content.jsonString
    }

    /// Writes freely. `on` gets everything written so far, again and again.
    static func write(_ text: String, rules: String, on: (String) -> Void) async throws -> String {
        var all = ""
        for try await part in session(rules).streamResponse(to: text, options: .init(temperature: 0.3, maximumResponseTokens: 400)) { all = part.content; on(all) }
        return all
    }

    /// Loads it before the first question, while the chat opens.
    static func warm() { if state == "ready" { LanguageModelSession().prewarm() } }

    private static func session(_ rules: String) -> LanguageModelSession {
        // What people write is theirs and only gets sorted: the stricter filter refuses words like "trago" or "deuda".
        LanguageModelSession(model: SystemLanguageModel(guardrails: .permissiveContentTransformations), instructions: rules)
    }

    /// The few pieces of JSON Schema the page uses: objects, lists, choices and plain values.
    private static func build(_ x: [String: Any], name: String) -> DynamicGenerationSchema {
        if let choices = x["enum"] as? [String] { return DynamicGenerationSchema(name: name, anyOf: choices) }
        switch x["type"] as? String {
        case "object":
            let props = x["properties"] as? [String: [String: Any]] ?? [:], order = x["required"] as? [String] ?? props.keys.sorted()
            return DynamicGenerationSchema(name: name, properties: order.compactMap { key in
                props[key].map { .init(name: key, description: $0["description"] as? String, schema: build($0, name: name + "_" + key)) }
            })
        case "array": return DynamicGenerationSchema(arrayOf: build(x["items"] as? [String: Any] ?? [:], name: name + "_item"), maximumElements: x["maxItems"] as? Int)
        case "number": return DynamicGenerationSchema(type: Double.self)
        case "boolean": return DynamicGenerationSchema(type: Bool.self)
        default: return DynamicGenerationSchema(type: String.self)
        }
    }
}
#endif
