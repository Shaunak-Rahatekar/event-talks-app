import os
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    is_cached = False
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        xml_data = response.text
    except Exception as e:
        print(f"Error fetching feed: {e}")
        is_cached = True
        # Try to read local fallback cache if it exists, for offline robustness
        cache_path = os.path.join(os.path.dirname(__file__), "feed_cache.xml")
        if os.path.exists(cache_path):
            with open(cache_path, "r", encoding="utf-8") as f:
                xml_data = f.read()
        else:
            raise e
    else:
        # Cache successful fetch
        try:
            cache_path = os.path.join(os.path.dirname(__file__), "feed_cache.xml")
            with open(cache_path, "w", encoding="utf-8") as f:
                f.write(xml_data)
        except Exception as cache_err:
            print(f"Error caching feed: {cache_err}")

    # Parse XML
    try:
        root = ET.fromstring(xml_data)
    except ET.ParseError as pe:
        # If parsing failed, return empty or raise
        raise ValueError(f"XML parsing failed: {pe}")

    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry_el in root.findall('atom:entry', ns):
        # Extract title (which acts as the date)
        title_el = entry_el.find('atom:title', ns)
        title = title_el.text if title_el is not None else "Unknown Date"
        
        # Extract ID
        id_el = entry_el.find('atom:id', ns)
        entry_id = id_el.text if id_el is not None else ""
        
        # Extract Updated
        updated_el = entry_el.find('atom:updated', ns)
        updated = updated_el.text if updated_el is not None else ""
        
        # Extract link
        link_el = entry_el.find('atom:link[@rel="alternate"]', ns)
        if link_el is None:
            link_el = entry_el.find('atom:link', ns)
        link = link_el.attrib.get('href', '') if link_el is not None else ""
        
        # Extract Content
        content_el = entry_el.find('atom:content', ns)
        content = content_el.text if content_el is not None else ""
        
        entries.append({
            "id": entry_id,
            "title": title,
            "updated": updated,
            "link": link,
            "content": content
        })
        
    return entries, is_cached

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    try:
        notes, is_cached = fetch_and_parse_feed()
        return jsonify({
            "success": True,
            "data": notes,
            "is_cached": is_cached
        })
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
