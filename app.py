import xml.etree.ElementTree as ET
import requests
import re
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# Namespace for Atom feed
NS = {'atom': 'http://www.w3.org/2005/Atom'}

def strip_html_tags(text):
    # Strip HTML tags
    clean = re.sub(r'<[^>]+>', '', text)
    # Replace multiple spaces/newlines with a single space
    clean = re.sub(r'\s+', ' ', clean).strip()
    return clean

def parse_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        response = requests.get(url, timeout=10)
        response.raise_for_status()
        xml_data = response.content
    except Exception as e:
        print(f"Error fetching feed: {e}")
        return []

    try:
        root = ET.fromstring(xml_data)
        entries = root.findall('atom:entry', NS)
        parsed_items = []
        
        for entry_idx, entry in enumerate(entries):
            date_elem = entry.find('atom:title', NS)
            date = date_elem.text.strip() if date_elem is not None and date_elem.text else "Unknown Date"
            
            id_elem = entry.find('atom:id', NS)
            entry_id = id_elem.text.strip() if id_elem is not None and id_elem.text else f"entry_{entry_idx}"
            
            link_elem = entry.find('atom:link', NS)
            link = link_elem.attrib.get('href', "") if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', NS)
            if content_elem is None or content_elem.text is None:
                continue
                
            html_content = content_elem.text.strip()
            
            # Split the content by <h3> headers to get individual release items
            parts = re.split(r'<h3>(.*?)</h3>', html_content)
            
            if len(parts) > 1:
                # parts[0] is the text before the first <h3> (usually empty)
                # parts[1] is header (e.g. Feature)
                # parts[2] is HTML content for that header
                for i in range(1, len(parts), 2):
                    note_type = parts[i].strip()
                    note_html = parts[i+1].strip() if i+1 < len(parts) else ""
                    note_text = strip_html_tags(note_html)
                    
                    parsed_items.append({
                        'date': date,
                        'id': f"{entry_id}#{note_type}_{i}",
                        'link': link,
                        'type': note_type,
                        'html': note_html,
                        'text': note_text
                    })
            else:
                # Fallback if no <h3> tags are found
                note_text = strip_html_tags(html_content)
                parsed_items.append({
                    'date': date,
                    'id': entry_id,
                    'link': link,
                    'type': 'General',
                    'html': html_content,
                    'text': note_text
                })
        
        return parsed_items
    except Exception as e:
        print(f"Error parsing feed: {e}")
        return []

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    notes = parse_release_notes()
    return jsonify(notes)

if __name__ == '__main__':
    app.run(debug=True, port=5001)
