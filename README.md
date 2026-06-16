# BigQuery Release Notes Hub 🚀

A high-fidelity, interactive web application built with **Python Flask** and **Vanilla Frontend (HTML5, JS, CSS)** that fetches the official Google Cloud BigQuery Release Notes Feed, parses the raw content into structured updates, and lets you compose and publish tweets about them on X (Twitter).

---

## ✨ Features

- **GCP Feed Parsing**: Dynamically fetches and parses the official BigQuery Release Notes RSS/Atom feed.
- **Offline Caching**: Uses a hybrid request system that caches feed XML data locally. If the external server is unreachable, it falls back to the cache seamlessly.
- **Granular Update Splitting**: Splits composite release logs by change type using `DOMParser` to render individual cards.
- **Categorized Highlighting**: Updates are automatically tagged with custom color badges:
  - 🟢 **Feature**
  - 🔴 **Issue / Bug**
  - 🟡 **Deprecation**
  - 🟣 **Change**
- **Dynamic Filters**:
  - Live full-text search across all updates.
  - Category filters to toggle specific change types.
  - Interactive sidebar listing dates for chronological navigation.
- **X / Twitter Intent Composer**:
  - Compose a tweet about any update from within the app.
  - Live character countdown (up to 280 characters).
  - SVG progress ring indicating text length.
  - Clipboard text copy & direct Web Intent posting to X.
- **Theme Toggle**: Switch between cosmic dark mode (default) and clean, professional light mode.
- **Fluid UI & Animations**: Built using glassmorphic cards, custom typography, shimmer loading skeletons, and responsive components.

---

## 📂 Project Structure

```text
bigquery-release-notes-app/
├── app.py                  # Flask Web Server & API
├── requirements.txt        # Python dependency manifest
├── .gitignore              # Git ignore rules
├── README.md               # Project documentation
├── templates/
│   └── index.html          # Core HTML interface
└── static/
    ├── app.js              # State manager & browser scripts
    └── style.css           # Glassmorphic responsive styling
```

---

## 🛠️ Setup & Running

### Prerequisites
- Python 3.8 or higher
- `pip` (Python Package Installer)

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Shaunak-Rahatekar/event-talks-app.git
   cd event-talks-app
   ```

2. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

### Running the Application

1. **Start the Flask server**:
   ```bash
   python app.py
   ```
2. **Access the application**:
   Open your browser and navigate to:
   ```text
   http://127.0.0.1:5000
   ```

---

## ⚙️ How It Works

1. **Backend Fetch**: The server fetches the feed from Google Cloud. If successful, it caches a copy in `feed_cache.xml`.
2. **Client Parsing**: The JavaScript receives JSON from `/api/release-notes` and uses a virtual DOM parser to split compound entries into separate updates.
3. **Reactive UI**: The UI updates dynamically as filters, searching, and theme toggling occur without making redundant server calls.
4. **Tweet Intent**: Clicking the **"Tweet Update"** button extracts the update details, formats them with links, and prepares the custom sharing modal.

---

## 📜 License
This project is open-source and available under the MIT License.
