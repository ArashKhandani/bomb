from flask import Flask, render_template, request, jsonify, Response, stream_with_context
from Core.bomber import WebBomber
import json
import time
import threading

app = Flask(__name__)
bomber = WebBomber()
active_attacks = {}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/start', methods=['POST'])
def start_attack():
    data = request.json
    targets_raw = data.get('targets', '')
    targets = [t.strip() for t in targets_raw.split(';') if t.strip()]
    threads = int(data.get('threads', 5))
    rounds = int(data.get('rounds', 10))
    delay = float(data.get('delay', 1.0))
    
    if not targets:
        return jsonify({'error': 'At least one target number is required'}), 400
    
    attack_id = str(int(time.time() * 1000))
    
    active_attacks[attack_id] = {
        'status': 'running',
        'progress': {'round': 0, 'success': 0, 'failed': 0, 'total': 0}
    }
    
    def run():
        bomber.start_attack(targets, threads, rounds, delay, attack_id, active_attacks)
    
    thread = threading.Thread(target=run)
    thread.daemon = True
    thread.start()
    
    return jsonify({'attack_id': attack_id})

@app.route('/api/status/<attack_id>')
def get_status(attack_id):
    if attack_id in active_attacks:
        return jsonify(active_attacks[attack_id])
    return jsonify({'status': 'not_found'}), 404

@app.route('/api/stop/<attack_id>', methods=['POST'])
def stop_attack(attack_id):
    if attack_id in active_attacks:
        bomber.stop_attack(attack_id)
        active_attacks[attack_id]['status'] = 'stopped'
        return jsonify({'status': 'stopped'})
    return jsonify({'error': 'Attack not found'}), 404

@app.route('/api/continue', methods=['GET'])
def continue_attack():
    try:
        with open('continue.json', 'r') as f:
            config = json.load(f)
        return jsonify(config)
    except FileNotFoundError:
        return jsonify({'error': 'No saved session found'}), 404

@app.route('/api/check-update', methods=['GET'])
def check_update():
    return jsonify({'update_available': False, 'version': '2.1.1'})

@app.route('/api/stream/<attack_id>')
def stream(attack_id):
    def generate():
        while True:
            if attack_id in active_attacks:
                data = active_attacks[attack_id]
                yield f"data: {json.dumps(data)}\n\n"
                if data['status'] in ['completed', 'stopped']:
                    break
            time.sleep(1)
    return Response(stream_with_context(generate()), mimetype="text/event-stream")

if __name__ == '__main__':
    app.run(debug=True, threaded=True, host='0.0.0.0', port=5000)