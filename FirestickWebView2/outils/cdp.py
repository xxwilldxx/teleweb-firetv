"""Exécute du JavaScript dans la WebView du Firestick via le protocole DevTools.
Usage : python cdp.py '<expression JS>'   (l'expression peut renvoyer une promesse)
Prérequis : adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>"""
import json, sys, urllib.request
import websocket

pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json"))
page = next(p for p in pages if p.get("type") == "page")
ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=60, suppress_origin=True)
ws.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {
    "expression": sys.argv[1], "awaitPromise": True, "returnByValue": True}}))
while True:
    r = json.loads(ws.recv())
    if r.get("id") == 1: break
res = r.get("result", {})
print(json.dumps(res.get("result", {}).get("value", res), ensure_ascii=False, indent=1))
