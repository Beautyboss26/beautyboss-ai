import SwiftUI

@MainActor
struct ConnectedBeautyBossHome: View {
    let api: BeautyBossAPI
    @State private var account: MemberAccount?
    @State private var email = ""
    @State private var sentTo: String?
    @State private var code = ""
    @State private var tool = BeautyTool.caption
    @State private var prompt = ""
    @State private var result = ""
    @State private var remaining: Int?
    @State private var consent = false
    @State private var busy = false
    @State private var status = ""
    @Environment(\.scenePhase) private var phase

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Staging test build — use test accounts only.")
                        .font(.footnote).foregroundStyle(.secondary)
                    if !status.isEmpty {
                        Text(status).accessibilityIdentifier("status")
                    }
                }
                if let account {
                    Section("Your membership") {
                        Text(account.email)
                        Text("\(account.pro ? "Pro" : "Free") membership · \(remaining ?? account.remaining) generations remaining")
                        Button("Refresh membership") { run { try await refresh() } }
                        Button("Sign out", role: .destructive) {
                            run {
                                defer { signedOut() }
                                try await api.logout()
                            }
                        }
                    }
                    Section("Create") {
                        Picker("Tool", selection: $tool) {
                            ForEach(BeautyTool.allCases.filter { account.pro || !$0.requiresPro }) { option in
                                Text(option.title).tag(option)
                            }
                        }
                        TextField("What would you like to create?", text: $prompt, axis: .vertical)
                            .lineLimit(4...8)
                        Text("Avoid personal or confidential information. Your request is processed by OpenAI to produce an AI result.")
                            .font(.footnote)
                        Toggle("I consent to sending this request to the AI service", isOn: $consent)
                        Button("Generate") {
                            let input = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
                            run {
                                let response = try await api.generate(tool: tool, prompt: input)
                                result = response.result
                                remaining = response.remaining
                                consent = false
                                try await refresh()
                            }
                        }
                        .disabled(!consent || prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || prompt.utf16.count > 3000 || (remaining ?? account.remaining) <= 0)
                        if !result.isEmpty {
                            Text(result).textSelection(.enabled)
                            ShareLink(item: result)
                        }
                    }
                    if account.pro {
                        Section("Recent creations") {
                            if account.history.isEmpty { Text("No saved results yet.") }
                            ForEach(Array(account.history.enumerated()), id: \.offset) { _, creation in
                                DisclosureGroup(BeautyTool(rawValue: creation.tool)?.title ?? creation.tool) {
                                    Text(creation.result).textSelection(.enabled)
                                    ShareLink(item: creation.result)
                                }
                            }
                        }
                    }
                } else {
                    Section("Sign in") {
                        TextField("Email address", text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Email me a code") {
                            let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
                            run {
                                sentTo = nil
                                code = ""
                                try await api.sendCode(email: address)
                                sentTo = address
                                status = "Check your email for a sign-in code."
                            }
                        }.disabled(email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        if let sentTo {
                            Text("Code sent to \(sentTo)").font(.footnote)
                            TextField("Code from your email", text: $code)
                                .keyboardType(.numberPad)
                                .textContentType(.oneTimeCode)
                            Button("Verify and sign in") {
                                run {
                                    let next = try await api.verify(email: sentTo, code: code.trimmingCharacters(in: .whitespacesAndNewlines))
                                    apply(next)
                                    code = ""
                                    self.sentTo = nil
                                }
                            }.disabled(!(6...10).contains(code.count))
                        }
                    }
                }
                if busy { ProgressView() }
            }
            .disabled(busy)
            .navigationTitle("BeautyBoss")
        }
        .onChange(of: phase) { _, newPhase in
            if newPhase == .active && account != nil && !busy { run { try await refresh() } }
        }
    }

    private func run(_ operation: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        busy = true
        status = ""
        Task {
            defer { busy = false }
            do { try await operation() }
            catch {
                if let apiError = error as? BeautyBossAPIError, apiError.status == 401, account != nil {
                    api.clearCookies()
                    signedOut()
                }
                status = error.localizedDescription
            }
        }
    }
    private func refresh() async throws {
        let next = try await api.account()
        apply(next)
    }
    private func apply(_ next: MemberAccount) {
        account = next
        remaining = next.remaining
        if !next.pro && tool.requiresPro { tool = .caption }
    }
    private func signedOut() {
        account = nil
        remaining = nil
        prompt = ""
        result = ""
        code = ""
        sentTo = nil
        consent = false
        tool = .caption
    }
}
