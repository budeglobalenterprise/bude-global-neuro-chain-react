# Bude Global Neuro-Chain

English | [தமிழ்](./i18n/README_TA.md) | [हिन्दी](./i18n/README_HI.md) | [简体中文](./i18n/README_CN.md) | [Español](./i18n/README_SP.md)

> **From Primitive Fire to Universal Intelligence: The Neural Blueprint of Human Ingenuity**
> **Innovation Network Visualization Platform**

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://reactjs.org/) [![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)](https://vitejs.dev/) [![License: GPL](https://img.shields.io/badge/License-GPL--3.0-yellow.svg)](LICENSE) [![Live Demo](https://img.shields.io/badge/Demo-Live-00C853)](https://invent.budeglobal.in/) [![Open Source](https://img.shields.io/badge/Open%20Source-❤-red)](https://github.com/budeglobalenterprise/bude-global-neuro-chain-react) [![Contributions Welcome](https://img.shields.io/badge/Contributions-Welcome-brightgreen)](https://github.com/budeglobalenterprise/bude-global-neuro-chain-react/issues) [![Good First Issues](https://img.shields.io/badge/Good%20First%20Issues-Available-blue)](https://github.com/budeglobalenterprise/bude-global-neuro-chain-react/issues?q=is%3Aissue+label%3A%22good+first+issue%22)

<p align="center">
  <a href="https://github.com/budeglobalenterprise/bude-global-neuro-chain-react/stargazers">
    <img src="https://img.shields.io/github/stars/budeglobalenterprise/bude-global-neuro-chain-react?style=social" alt="GitHub stars">
  </a>
  <a href="https://github.com/budeglobalenterprise/bude-global-neuro-chain-react/network">
    <img src="https://img.shields.io/github/forks/budeglobalenterprise/bude-global-neuro-chain-react?style=social" alt="GitHub forks">
  </a>
</p>

**[→ Explore the live demo](https://invent.budeglobal.in/)**

Interactive visualization of human innovation as a non-linear network, showing how technologies build upon each other from fire to AGI. Powered by Bude Global.

![Neuro Chain Universe](public/images/neuro-chain-preview.png)

## 🚀 Hand Gesture Control (Beta)

Navigate the network with your webcam. Turn it on under ⚙️ View Settings → Hand Gestures.

| Hand Gestures                                                      | Futuristic HUD                                 |
| :----------------------------------------------------------------- | :--------------------------------------------- |
| ![Hand Gestures in Action](public/images/hand_gestures_action.png) | ![HUD Preview](public/images/hud_preview.png)  |
| _Pre-trained gesture recognition, frame-throttled for smoothness_  | _Real-time landmark tracking & scanning lines_ |

### Key interaction Features:

- **Air Mouse**: Point to move an on-screen cursor, pinch to click, pinch and move to drag or scroll. It works on the buttons and panels too.
- **Motion Patterns**: Sweep an open hand left or right to step through history. Draw a circle with one finger to switch between 2D and 3D.
- **Hand Signs**: ✋ move the view, 🙌 two hands to zoom, 🤟 zoom in, 👎 zoom out, 👍 open the node you pointed at, ✌️ reset, ✊ pause.
- **Dynamic LOD (Level of Detail)**: Draws fewer links and no glow while a gesture is moving the view.
- **Background Intelligence**: Pre-trained MediaPipe `GestureRecognizer` (Tasks-Vision) classifies named hand gestures, frame-throttled (~24fps) to stay smooth. Gesture scoring, smoothing and the state machine run in a dedicated **Web Worker** to keep that work off the render path.
- **Cinematic Feedback**: High-tech HUD with scanning effects, lock-on crosshairs, and spatial ripples on intent execution.

---

## 📊 Live Network Statistics

- **704 innovations** from stone tools to AGI
- **890 connections** showing how they influenced each other
- **9 clusters** (information, biology, energy and more)

This data is a work in progress. 116 innovations have no date yet. 677 of the 890 connections link to a source that describes the relationship, nearly always a Wikipedia article; the other 213 have no source. A source shows the two are related, not that one caused the other. Treat paths as a starting point for research, not as proof of historical cause. `npm run check:data -- --verbose` lists what needs review.

---

## 📋 Table of Contents

- [Community](#community)
- [Inspiration](#inspiration)
- [About Bude Global](#-about-bude-global)
- [What This Is](#what-this-is)
- [Why It Matters](#why-it-matters)
- [Features](#-features)
- [How It Works](#how-it-works)
- [Getting Started](#getting-started)
- [Project Structure](#project-structure)
- [How to Use](#how-to-use)
- [Data Schema](#data-schema)
- [Contributing](#-contributing)
- [Deployment](#deployment)
- [The Neuro-Chain Model](#the-neuro-chain-model)
- [Technical Notes](#technical-notes)
- [Acknowledgments](#acknowledgments)
- [License](#license)

## Community

This project is part of a broader effort to rethink how we learn, build, and share knowledge.

- **💬 Join the conversation** — [WhatsApp Community](https://chat.whatsapp.com/JSa5qnGbqAE76DEav1KCK6)
- **🌍 Community hub** — [budeglobal.in/community](https://www.budeglobal.in/community)
- **📺 Updates and ideas** — [YouTube Channel](https://www.youtube.com/channel/UC0SOuDkpL6qpIF1o4wRhqRQ)

---

## Inspiration

This project was inspired by [_The Thinking Game_](https://www.youtube.com/watch?v=d95J8yzvjbQ), a documentary by Google DeepMind about how thinking systems — including human intelligence and AI — evolve and connect over time.

If you're interested in the philosophy behind this work, that's a good place to start.

---

## 🌟 About Bude Global

Bude Global specializes in visualizing complex innovation networks and technology dependencies. This Neuro-Chain platform demonstrates our capability to transform data into intuitive, interactive visual experiences.

---

## What This Is

Innovation doesn't happen in a straight line. Ideas connect, combine, and build on each other in ways that timelines can't capture. The wheel enables carts, carts enable trade routes, trade routes enable cultural exchange, cultural exchange sparks new ideas — and suddenly you're looking at the printing press.

This project visualizes that reality: a network where each node represents a breakthrough, discovery, or technology, and the connections show how they influenced each other across time and space.

It's a tool for exploration, learning, and rethinking how we understand progress itself.

---

## Why It Matters

We're taught to see history as a sequence of events. But innovation is a _system_ — messy, interconnected, and emergent. When you see it as a network, patterns emerge:

- How ancient tools enabled modern computing
- Why certain breakthroughs were only possible after others
- The hidden dependencies between seemingly unrelated fields
- How ideas from different cultures and eras cross-pollinate

This project makes those relationships visible. It's for anyone curious about how we got here — and where we might go next.

---

## 🚀 Features

- **Path finder**: Pick two innovations and see the chain that links them, such as Fire → Cooking → Agriculture → Selective Breeding → Genetics → CRISPR
- **Dependency tracing**: Select an innovation to see what it was built on and what it led to
- **Timeline**: Play history from the first stone tools to today
- **3D view**: Turn the network around in perspective, with each cluster as its own cloud. Open it directly with `?view=3d`
- **Share links**: Copy a link that restores the innovation or path, year, zoom and 3D view
- **Search**: Find an innovation and move the camera to it
- **Light, dark and system appearance**: Follows your device by default; change it under View Settings
- **13 map styles** with force-directed, grid and radial layouts
- **Live data editor**: Edit the JSON in the browser, with validation
- **Export**: PNG, SVG and JSON
- **Gesture control (beta)**: Webcam hand tracking with MediaPipe, processed on your device
- **100% static**: No server required

---

## How It Works

- **Canvas 2D rendering** in a single animation loop. The camera lives outside React state, so panning never re-renders the interface.
- **Viewport culling and level of detail**: only what is on screen is drawn, and the strongest links are kept when zoomed out.
- **Built-in physics** with a spatial hash for repulsion. The layout cools down and then sleeps to save CPU.
- **Plain JSON data** in `src/data`, checked in CI.

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/budeglobalenterprise/bude-global-neuro-chain-react.git
cd bude-global-neuro-chain-react

# Install dependencies
npm install
```

### Running Locally

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Lint, test and check the data
npm run lint
npm test
npm run check:data
```

The first run downloads the hand gesture model (about 8 MB), so it needs an internet connection.

Open your browser to `http://localhost:3000` and start exploring.

---

## Project Structure

```
bude-global-neuro-chain-react/
├── public/
├── src/
│   ├── components/          # React components
│   │   ├── CanvasNetwork.jsx
│   │   ├── TitleBlock.jsx
│   │   ├── Legend.jsx
│   │   ├── Panel.jsx
│   │   ├── ClusterView.jsx
│   │   ├── DataEditor.jsx
│   │   ├── Controls.jsx
│   │   ├── PathFinder.jsx
│   │   ├── TimelineControl.jsx
│   │   └── ...
│   ├── data/                # JSON data files
│   │   ├── clusters.json    # 9 cluster definitions
│   │   ├── nodes.json       # innovation nodes
│   │   ├── edges.json       # connections
│   │   └── descriptions.json # Cluster descriptions
│   ├── gesture/             # Webcam gesture control
│   ├── utils/               # Graph queries, export, culling
│   ├── styles/              # CSS modules
│   ├── App.jsx              # Main application
│   └── main.jsx             # Entry point
├── vite.config.js
└── package.json
```

---

## How to Use

### Navigation

- **Mouse drag** — pan around the canvas
- **Mouse wheel** — zoom in and out
- **Hover over nodes** — see tooltips with details
- **Click a node** — see what it was built on and what it led to
- **Click legend items** — focus on specific clusters
- **⟲ button** — reset view to origin
- **⏸/▶ button** — pause/resume animation
- **⏳ button** — open the timeline
- **🧭 button** — find a path between two innovations
- **3D button** — switch to the 3D view: drag or use the arrow keys to turn, Shift + drag (or two fingers) to move, scroll or pinch to zoom
- **↓ button** — export PNG, SVG or JSON, or copy a share link
- **Keyboard** — Ctrl+K search, Space pause, R reset, arrows pan, Esc close, ? help
- **Gesture Status** — click the status badge to open the gesture guide

### Editing Data

The right panel includes a live data editor where you can:

1. Select any data file (nodes, edges, clusters, descriptions)
2. Edit the JSON directly
3. Click "Apply Changes" to see updates in real-time

All changes are validated before being applied.

---

## Data Schema

### clusters.json

```json
{
  "cluster_id": {
    "color": "#hex",
    "label": "Display Name"
  }
}
```

### nodes.json

```json
[
  {
    "id": "unique_id",
    "label": "Display Label",
    "cluster": "cluster_id",
    "x": 0,
    "y": 0,
    "size": 16,
    "year": -3500, // optional, negative for BCE
    "description": "Text", // optional
    "wikiUrl": "https://..." // optional
  }
]
```

### edges.json

```json
[
  {
    "source": "node_id",
    "target": "node_id",
    "type": "forward" | "accelerates" | "backlink",
    "weight": 7, // 1-10, how strong the influence is
    "refs": [{ "title": "Article name", "url": "https://..." }] // optional: sources for this connection
  }
]
```

### descriptions.json

```json
{
  "cluster_id": {
    "title": "Cluster Title",
    "body": "HTML description",
    "links": ["→ Target"],
    "backlinks": ["← Source"]
  }
}
```

---

## 🤝 Contributing

This project is built as a shared exploration of how human innovation evolves. Contributions are welcome from **developers, designers, historians, educators, researchers, writers, and curious thinkers**. Code is important here—but so are ideas, structure, clarity, and storytelling.

If you find this concept interesting, you already qualify as a contributor.

---

## 🧭 Ways to Contribute

There’s no single “right” way to help. Some meaningful ways to contribute include:

### 🔧 Development & Engineering

- Improve performance for larger and denser graphs
- Refactor components for clarity and maintainability
- Add interactions, animations, or layout improvements
- Fix bugs or edge cases

### 🎨 UI / UX & Visualization

- Improve node layout, spacing, and labeling
- Experiment with zooming, grouping, or filtering ideas
- Make the visualization more intuitive for first-time users
- Propose new visual metaphors for representing innovation

### 🧠 Content & Knowledge

- Add new **innovation nodes** (technologies, ideas, discoveries)
- Improve relationships between nodes (dependencies, influences)
- Suggest better naming, categorization, or timelines
- Provide historical or conceptual context where helpful

### 📖 Documentation & Accessibility

- Improve README clarity or onboarding steps
- Add comments or explanations to complex logic
- Improve keyboard navigation, color contrast, or screen reader support
- Help make the project understandable to non-developers

### 🌍 Community & Reach

- Translations into other languages
- Sharing the project with relevant communities
- Helping new contributors get started

---

## 🚀 How to Contribute (Step by Step)

1. **Fork the repository**
   Create your own copy of the project on GitHub.

2. **Create a new branch**
   Use a descriptive name related to your change:

   ```sh
   git checkout -b feature/your-idea
   ```

3. **Make your changes**
   Keep changes focused and incremental where possible.

4. **Test locally**
   Make sure the app runs and your changes behave as expected.

5. **Submit a Pull Request**
   In your PR description, explain:
   - What you changed
   - Why you made the change
   - Any design or technical decisions worth noting

A maintainer will review your PR and may suggest improvements. This is part of collaboration, not criticism.

---

## 🏷️ Issues & Task Selection

If you’re unsure where to start, look for issues labeled:

- **`good first issue`** — beginner-friendly tasks
- **`help wanted`** — tasks needing community input
- **`ui` / `visualization`** — design-focused work

If you have an idea that isn’t listed, feel free to open an issue to discuss it before starting work.

---

## 🌱 First-Time Contributor?

You’re especially welcome here.

Open source can feel intimidating, but this project is intentionally designed to be a **safe place to learn and experiment**. Start small:

- Fix a typo
- Improve a label or tooltip
- Add a single innovation node
- Ask a question in an issue

There are no “small” contributions—each one helps shape the network.

---

## 🧠 Collaboration Philosophy

- Be respectful and constructive
- Assume good intent
- Ask questions early
- Share ideas openly

This project grows through collaboration, curiosity, and thoughtful iteration—not perfection.

---

## Deployment

This is a static site that can be deployed anywhere:

### Cloudflare Pages

```bash
npm run build
# Upload dist/ folder to Cloudflare Pages
```

### Netlify

```bash
npm run build
# Deploy dist/ folder via Netlify CLI or drag-and-drop
```

### Vercel

```bash
npm run build
# Deploy via Vercel CLI: vercel --prod
```

### GitHub Pages

```bash
npm run build
# Push dist/ folder to gh-pages branch
```

---

## The Neuro-Chain Model

This visualization represents invention as a **non-linear network** rather than a linear timeline:

- **Forward links** — direct technological dependencies
- **Backlinks** — reverse dependencies (shown as dashed lines)
- **Hubs** — high-connectivity nodes like Fire, Electricity, AGI
- **Clusters** — thematic groupings (Energy, Tools, Bio, Info, etc.)
- **Open-ended** — AGI leads to unknown future inventions (∞)

The network structure reveals patterns invisible in traditional timelines: why certain inventions cluster together, which breakthroughs acted as catalysts, and how seemingly distant ideas influence each other.

---

## Technical Notes

### Performance

- Memoized components with `React.memo`
- O(1) node lookups via Map data structures
- Code splitting and vendor chunk separation
- Terser minification for production builds

### Security

- DOMPurify sanitization for all HTML content
- No `eval()` usage
- Content Security Policy in `index.html` (still allows inline scripts, for analytics)
- XSS-safe JSON parsing with validation

## Acknowledgments

Most innovation descriptions come from [Wikipedia](https://www.wikipedia.org/), used under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Special thanks to [@aravind-govindhasamy](https://github.com/aravind-govindhasamy) for their contributions to this project.

---

### License

**GNU GENERAL PUBLIC LICENSE Version 3**  
Free to use, modify, and distribute for open-source projects.  
See [LICENSE](LICENSE) for details.

## Final Thought

Innovation is a network, not a timeline. This project is an attempt to see it that way — and to build tools that help others see it too.

If that idea resonates with you, we'd love to have you here.
