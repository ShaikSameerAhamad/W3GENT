# W3GENT — Scope Decision: Automatic Client Website Agentification

**Decision date:** 20 November 2026  
**Decision status:** Confirmed founder direction  
**Implementation status:** FUTURE ROADMAP ONLY / NOT IN CURRENT BUILD  
**Change type:** Scope clarification, not a new functional requirement or an implemented feature

## 1. What is deferred

A website owner (client) enters the URL of an ordinary, non-agentic website and W3GENT automatically analyzes it, extracts approved data/actions, generates a compliant agent network, configures its runtime, and deploys the agentic experience on the client's own site. Potential future pieces include:

- Website ownership/permission verification and CMS integrations (WordPress/Shopify/Webflow/custom).
- Public-site crawling, sitemap ingestion, document/form/API capability discovery.
- Automated agent-network generation from website source or authorized APIs.
- Assisted integration of real first-party site actions into the client's existing business logic.
- Installable scripts/plugins or downloadable bundles for client-site deployment, rollout and updates.
- Automated client-specific safety, compatibility, and agentification checks.

**None of these features is a current acceptance gate, implementation backlog ticket, release blocker or required demo flow.** Do not build them unless the founder explicitly changes scope. Do not advertise an arbitrary-URL-to-working-agent capability in today's product.

## 2. What absolutely remains in scope

1. **W3GENT is itself a fully conforming, working first-party agentic website**, with publicly published manifest/network, real browser runtime, own agents, site-owned registered actions and interoperability tests (see `07_FIRST_PARTY_AGENTIC_WEBSITE_REQUIREMENTS.md`). This is completely different from automatically agentifying clients' sites.
2. **Discovery/connection and visual network tooling:** import, validate, configure, test and debug **already-agentic** websites and publish/export compatible agent network configuration. User-provided network definitions and authorized technical integrations are permitted.
3. **Reusable provider-owned actions/embeds:** participating agentic website owners/developers register and publish their **existing approved actions** through explicit schemas/SDK/bridge. W3GENT does **not** automatically extract private capabilities from arbitrary websites.
4. **Monitoring/subscriptions/actions:** subscribe to explicitly exposed, permitted public condition sources; notify and facilitate user-approved provider-origin actions.
5. **Provider documentation/onboarding:** instructions for an owner/developer to manually connect an existing conforming agentic site and register published capabilities remain in scope. "Publisher onboarding" does **not** mean automatic website conversion.
6. **SDK and conforming bundle export:** export configs and standard integration assets for agentic sites; this is **not** a promise to modify, convert, or deploy an unrelated website automatically.

## 3. Explicit non-goals for the present release

- Pasting `https://ordinary-site.example` and receiving a functioning, integrated agentic site automatically.
- Crawling arbitrary client sites and inferring production-ready business actions from the HTML alone.
- One-click WordPress, Shopify, Webflow or any CMS installation and ongoing management.
- Automatically injecting tools into a third-party site without owner access or authorized API integration.
- Deploying onto a client's domain without verified permissions and deployment access.

If only a public URL is available, W3GENT may **inspect published discovery metadata** where the consent/privacy rules permit; this must not be presented as automatic site conversion or privileged access to the client's state.

## 4. AI coding instructions

- Keep the three core W3GENT capability areas equal and unified; do not create a new present-day fourth pillar for client agentification.
- Treat this document as an explicit override if any generic references to 'publisher onboarding', 'new provider', 'agentify-website skill', 'website owner', 'site export' or 'SDK' appear to suggest URL-to-agentification.
- The official Cognizant `agentify-website` skill is an **upstream technical/reference tool**, not a feature we are currently tasked to reproduce.
- Document future extension seams (website ownership proof, sources, action-integration adapters) in architecture notes if useful, but do not ship scaffolding pretending these features work.
- Exclude deferred features from release checklists and requirement completion percentages. No FR ID or test status may be silently assigned to this future roadmap.

## 5. When to reconsider

Reopen only after an explicit founder decision. Before implementing, validate client demand, technical access constraints, source versus URL-only behavior, real action safety, platform/CMS authorization, license compatibility and actual differentiation from official Cognizant tooling.

**One-sentence guardrail:** W3GENT currently helps people work with the Open Agentic Web; a future version may also help ordinary websites join it automatically.
