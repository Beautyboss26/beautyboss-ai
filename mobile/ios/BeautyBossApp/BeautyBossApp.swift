import SwiftUI

@main
struct BeautyBossApp: App {
    private let api = BeautyBossAPI.configured()
    var body: some Scene {
        WindowGroup {
            Group {
                if let api {
                    ConnectedBeautyBossHome(api: api)
                } else {
                    BeautyBossHome()
                }
            }
                .tint(Color(red: 0.43, green: 0.13, blue: 0.33))
        }
    }
}

enum BeautyTool: String, CaseIterable, Identifiable {
    case caption, promo, reply, price, calendar, bio
    var id: String { rawValue }
    var title: String {
        switch self {
        case .caption: "Caption Writer"
        case .promo: "Promo Generator"
        case .reply: "Client Reply"
        case .price: "Pricing Helper"
        case .calendar: "Marketing Calendar"
        case .bio: "Business Bio"
        }
    }
    var detail: String {
        switch self {
        case .caption: "Instagram & TikTok captions"
        case .promo: "Promotions for your services"
        case .reply: "Professional client messages"
        case .price: "Service pricing ideas"
        case .calendar: "Plan a month of content"
        case .bio: "Describe your business"
        }
    }
    var icon: String {
        switch self {
        case .caption: "camera"
        case .promo: "tag"
        case .reply: "bubble.left.and.bubble.right"
        case .price: "dollarsign.circle"
        case .calendar: "calendar"
        case .bio: "sparkles"
        }
    }
    var requiresPro: Bool { self == .calendar || self == .bio }
    var sample: String {
        switch self {
        case .caption: "A little self-care goes a long way. ✨ Ready for your next beauty appointment? Book your spot today!"
        case .promo: "Treat yourself this week! Ask about our featured service and available appointments. Add your actual offer and dates before posting."
        case .reply: "Thank you for reaching out! I'd be happy to help. Could you share your preferred service and appointment date?"
        case .price: "List your supplies, time, overhead and desired margin. Review your local market and set a price that covers your costs."
        case .calendar: "Week 1: Introduce your services. Week 2: Share a helpful tip. Week 3: Show your process. Week 4: Invite clients to book."
        case .bio: "Independent beauty professional dedicated to helping clients feel confident. Share your specialties, location and booking information."
        }
    }
}

struct Creation: Identifiable {
    let id = UUID()
    let tool: BeautyTool
    let result: String
}

struct BeautyBossHome: View {
    @State private var selectedTool: BeautyTool?
    @State private var history: [Creation] = []
    @State private var previewPro = false
    private let plum = Color(red: 0.15, green: 0.02, blue: 0.13)

    var body: some View {
        TabView {
            NavigationStack {
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        HStack(spacing: 12) {
                            if let logo = UIImage(named: "icon-512.png") {
                                Image(uiImage: logo)
                                    .resizable()
                                    .scaledToFit()
                                    .frame(width: 54, height: 54)
                                    .clipShape(RoundedRectangle(cornerRadius: 14))
                                    .accessibilityHidden(true)
                            }
                            Text("BeautyBoss").font(.title.bold())
                        }
                        Text("Grow your beauty business faster.")
                            .font(.largeTitle.bold())
                            .foregroundStyle(.white)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(24)
                            .background(plum, in: RoundedRectangle(cornerRadius: 24))
                        Text("Demo preview — no real AI requests, accounts or payments.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        Text("Your tools").font(.title2.bold())
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 12) {
                            ForEach(BeautyTool.allCases) { tool in
                                Button {
                                    selectedTool = tool
                                } label: {
                                    VStack(alignment: .leading, spacing: 8) {
                                        Image(systemName: tool.icon).font(.title2)
                                        Text(tool.title).font(.headline)
                                        Text(tool.detail).font(.footnote).foregroundStyle(.secondary)
                                        if tool.requiresPro {
                                            Label("Pro", systemImage: previewPro ? "checkmark.circle" : "lock")
                                                .font(.caption.bold())
                                        }
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 128, alignment: .topLeading)
                                    .padding(14)
                                    .background(.background, in: RoundedRectangle(cornerRadius: 16))
                                    .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(.quaternary))
                                }
                                .buttonStyle(.plain)
                                .accessibilityIdentifier("tool-\(tool.rawValue)")
                                .disabled(tool.requiresPro && !previewPro)
                            }
                        }
                    }.padding()
                }
                .navigationTitle("Create")
                .sheet(item: $selectedTool) { tool in
                    NavigationStack {
                        CreatorView(tool: tool, canSave: previewPro) { entry in
                            history.insert(entry, at: 0)
                        }
                    }
                }
            }
            .tabItem { Label("Create", systemImage: "sparkles") }

            NavigationStack {
                List {
                    if history.isEmpty {
                        ContentUnavailableView("No saved examples", systemImage: "tray", description: Text("Enable the Pro demo to save sample creations."))
                    }
                    ForEach(history) { entry in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(entry.tool.title).font(.headline)
                            Text(entry.result)
                            ShareLink(item: entry.result) { Label("Share example", systemImage: "square.and.arrow.up") }
                        }
                    }
                }.navigationTitle("Creations")
            }
            .tabItem { Label("Creations", systemImage: "bookmark") }

            NavigationStack {
                Form {
                    Section("Preview") {
                        Button {
                            previewPro.toggle()
                        } label: {
                            Label(previewPro ? "Disable Pro demo" : "Enable Pro demo",
                                  systemImage: previewPro ? "checkmark.circle.fill" : "lock.open")
                        }
                        .accessibilityIdentifier("preview-pro")
                        Text(previewPro ? "Pro demo enabled" : "Free demo enabled")
                            .font(.footnote)
                            .accessibilityIdentifier("preview-status")
                        Text("This switch only unlocks demo screens. It does not create a subscription or grant access to the live service.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                    Section("Privacy") {
                        Text("Do not enter private client information. This preview uses fixed example text, not an AI service.")
                    }
                    Section("Data") {
                        Button("Clear demo creations", role: .destructive) { history.removeAll() }
                    }
                }.navigationTitle("Settings")
            }
            .tabItem { Label("Settings", systemImage: "gearshape") }
        }
    }
}

struct CreatorView: View {
    let tool: BeautyTool
    let canSave: Bool
    let onSave: (Creation) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var result = ""
    @State private var saved = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(tool.detail).foregroundStyle(.secondary)
                Text("This is an example, not a personalized AI result.")
                    .font(.footnote)
                Button("Show sample") {
                    result = tool.sample
                    saved = false
                }.buttonStyle(.borderedProminent)
                if !result.isEmpty {
                    Text(result)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 16))
                    ShareLink(item: result) { Label("Share", systemImage: "square.and.arrow.up") }
                    if canSave {
                        Button(saved ? "Saved" : "Save example") {
                            onSave(Creation(tool: tool, result: result))
                            saved = true
                        }.disabled(saved)
                    }
                }
            }.padding()
        }
        .navigationTitle(tool.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
    }
}
