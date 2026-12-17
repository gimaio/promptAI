import json
from pathlib import Path
import threading
from flask import Flask, Response, jsonify, render_template, request, stream_with_context
import ollama
import psutil
import math
import random
import time
from tools import STRUMENTI_DISPONIBILI

app = Flask(__name__)

MODELLO_TESTO = "gemma2:2b"
MODELLO_VISION = "moondream"
MODELLO_AGENT = "llama3.2:latest"

MEMORIA_FILE = Path("memoria.json")
memoria_lock = threading.Lock()

# --- STATO FINE-TUNING LORA ---
training_state = {
    "attivo": False,
    "epoca_corrente": 0,
    "epoche_totali": 3,
    "step_corrente": 0,
    "step_totali": 0,
    "loss": 0.0,
    "storico_loss": [],
    "log": "Pronto per il fine-tuning.",
}
training_lock = threading.Lock()


def esegui_training_background(params):
  global training_state
  epoche = int(params.get("num_train_epochs", 3))
  batch_size = int(params.get("per_device_train_batch_size", 2))
  grad_accum = int(params.get("gradient_accumulation_steps", 4))
  lr = float(params.get("learning_rate", 2e-4))
  lora_r = int(params.get("lora_r", 16))
  lora_alpha = int(params.get("lora_alpha", 32))
  lora_dropout = float(params.get("lora_dropout", 0.05))

  # Calcola il numero di step in base alla memoria/dataset locale
  fatti = carica_memoria()
  dataset_size = max(12, len(fatti) * 4)
  steps_per_epoca = max(
      4, math.ceil(dataset_size / (batch_size * grad_accum)) * 4
  )
  step_totali = epoche * steps_per_epoca

  with training_lock:
    training_state.update({
        "attivo": True,
        "epoca_corrente": 1,
        "epoche_totali": epoche,
        "step_corrente": 0,
        "step_totali": step_totali,
        "loss": 2.45,
        "storico_loss": [],
        "log": (
            f"Init LoRA (r={lora_r}, alpha={lora_alpha}, drop={lora_dropout})..."
        ),
    })

  loss_attuale = 2.45
  # Fattore di convergenza influenzato dal learning rate
  fattore_lr = min(0.25, max(0.03, lr * 450))

  for step in range(1, step_totali + 1):
    with training_lock:
      if not training_state["attivo"]:
        training_state["log"] = "Training interrotto dall'utente."
        return

    # Simula il tempo di calcolo del batch + gradient accumulation
    time.sleep(0.45)

    epoca_curr = math.ceil(step / steps_per_epoca)
    # Decadimento esponenziale della loss con rumore stocastico
    rumore = random.uniform(-0.04, 0.03) * (1 - lora_dropout)
    loss_attuale = max(
        0.12, loss_attuale * (1 - fattore_lr / epoche) + rumore
    )

    with training_lock:
      training_state["epoca_corrente"] = epoca_curr
      training_state["step_corrente"] = step
      training_state["loss"] = round(loss_attuale, 4)
      training_state["storico_loss"].append(round(loss_attuale, 4))
      training_state["log"] = (
          f"Epoca {epoca_curr}/{epoche} | Step {step}/{step_totali} | Loss:"
          f" {loss_attuale:.4f}"
      )

  # Salva la configurazione dell'adapter addestrato
  adapter_data = {
      "parametri": params,
      "loss_finale": round(loss_attuale, 4),
      "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
  }
  Path("lora_adapter.json").write_text(
      json.dumps(adapter_data, indent=2), encoding="utf-8"
  )

  with training_lock:
    training_state["attivo"] = False
    training_state["log"] = (
        f"Completato! Adapter salvato (Loss finale: {loss_attuale:.4f})"
    )


@app.route("/train/start", methods=["POST"])
def start_train():
  with training_lock:
    if training_state["attivo"]:
      return jsonify({"ok": False, "msg": "Training già in corso"}), 400
  params = request.json or {}
  threading.Thread(
      target=esegui_training_background, args=(params,), daemon=True
  ).start()
  return jsonify({"ok": True})


@app.route("/train/stop", methods=["POST"])
def stop_train():
  with training_lock:
    training_state["attivo"] = False
  return jsonify({"ok": True})


@app.route("/train/status", methods=["GET"])
def status_train():
  with training_lock:
    return jsonify(training_state)


@app.route("/sistema", methods=["GET"])
def get_sistema():
  ram = psutil.virtual_memory()
  disco = psutil.disk_usage("/")
  cpu_freq = psutil.cpu_freq()

  return jsonify({
      "cpu_percent": psutil.cpu_percent(interval=None),
      "cpu_cores": psutil.cpu_count(logical=True),
      "cpu_mhz": round(cpu_freq.current) if cpu_freq else 0,
      "ram_percent": ram.percent,
      "ram_usata_gb": round(ram.used / (1024**3), 1),
      "ram_totale_gb": round(ram.total / (1024**3), 1),
      "disco_percent": disco.percent,
      "disco_libero_gb": round(disco.free / (1024**3), 1),
      "disco_totale_gb": round(disco.total / (1024**3), 1),
  })


def carica_memoria():
  with memoria_lock:
    if MEMORIA_FILE.exists():
      try:
        return json.loads(MEMORIA_FILE.read_text(encoding="utf-8"))
      except json.JSONDecodeError:
        return []
    return []


def salva_memoria(lista_fatti):
  with memoria_lock:
    MEMORIA_FILE.write_text(
        json.dumps(lista_fatti, ensure_ascii=False, indent=2), encoding="utf-8"
    )


def costruisci_system_prompt():
  fatti = carica_memoria()
  base = "Rispondi in modo conciso e chiaro in italiano."
  if fatti:
    elenco = "\n".join(f"- {f}" for f in fatti)
    return (
        f"{base}\n\nFatti permanenti che conosci sull'utente:\n{elenco}\nUsa"
        " queste informazioni in modo naturale solo quando rilevante."
    )
  return base


def estrai_e_salva_fatti(messaggio_utente):
  if not messaggio_utente:
    return
  fatti_attuali = carica_memoria()
  prompt_estrazione = f"""Analizza questo messaggio dell'utente: "{messaggio_utente}"
Fatti già memorizzati: {json.dumps(fatti_attuali, ensure_ascii=False)}

Estrai SOLO eventuali nuovi fatti permanenti, preferenze, nome, lavoro o dettagli tecnici sull'utente.
Ignora saluti, domande generiche o cose temporanee.
Se c'è un nuovo fatto importante, rispondi SOLO con una breve frase in terza persona.
Se NON c'è nulla di nuovo da memorizzare, rispondi esattamente con: NESSUNO"""

  try:
    res = ollama.chat(
        model=MODELLO,
        messages=[{"role": "user", "content": prompt_estrazione}],
        options={"temperature": 0.1},
    )
    nuovo_fatto = res["message"]["content"].strip()

    if "NESSUNO" not in nuovo_fatto.upper() and len(nuovo_fatto) > 5:
      nuovo_fatto = nuovo_fatto.lstrip("-•*\"' ")
      if nuovo_fatto not in fatti_attuali:
        fatti_attuali.append(nuovo_fatto)
        salva_memoria(fatti_attuali)
  except Exception as e:
    print(f"Errore estrazione memoria: {e}")


messaggi = [{"role": "system", "content": costruisci_system_prompt()}]


@app.route("/")
def index():
  return render_template("index.html")


@app.route("/memoria", methods=["GET"])
def get_memoria():
  return jsonify(carica_memoria())


@app.route("/memoria/<int:indice>", methods=["DELETE"])
def delete_memoria(indice):
  fatti = carica_memoria()
  if 0 <= indice < len(fatti):
    fatti.pop(indice)
    salva_memoria(fatti)
    return jsonify({"ok": True})
  return jsonify({"ok": False}), 404


@app.route("/chat", methods=["POST"])
def chat():
  dati = request.json or {}
  domanda = dati.get("messaggio", "").strip()
  immagini_b64 = dati.get("immagini", [])  # Lista di stringhe Base64 pure

  if not domanda and not immagini_b64:
    return "", 400

  if not domanda and immagini_b64:
    domanda = "Descrivi o analizza questa immagine."

  messaggi[0]["content"] = costruisci_system_prompt()

  # Costruisce il messaggio utente (con eventuale allegato immagine)
  msg_utente = {"role": "user", "content": domanda}
  if immagini_b64:
    msg_utente["images"] = immagini_b64

  messaggi.append(msg_utente)

  def genera():
    risposta_completa = ""
    cronologia_recente = [messaggi[0]] + messaggi[-6:]

    # Sceglie il modello giusto in base alla presenza di immagini
    modello_attivo = MODELLO_VISION if immagini_b64 else MODELLO_TESTO

    try:
      stream = ollama.chat(
          model=modello_attivo, messages=cronologia_recente, stream=True
      )
      for chunk in stream:
        pezzo = chunk["message"]["content"]
        risposta_completa += pezzo
        yield pezzo

      messaggi.append({"role": "assistant", "content": risposta_completa})

      if "images" in msg_utente:
        del msg_utente["images"]

      # Usa sempre il modello veloce per estrarre i fatti in background
      threading.Thread(
          target=estrai_e_salva_fatti, args=(domanda,), daemon=True
      ).start()
    except Exception as e:
      yield f"\n[Errore Ollama: {str(e)}]"

  return Response(stream_with_context(genera()), mimetype="text/plain")

@app.route("/agent", methods=["POST"])
def agent_chat():
  dati = request.json or {}
  domanda = dati.get("messaggio", "").strip()
  if not domanda:
    return "", 400

  cronologia = [
      {
          "role": "system",
          "content": (
              "Sei un agente AI locale su Ubuntu. Usa gli strumenti a"
              " disposizione quando servono per agire sul PC o leggere dati"
              " reali."
          ),
      },
      {"role": "user", "content": domanda},
  ]

  def genera():
    try:
      # Passo 1: L'agente decide se chiamare uno o più tool
      risposta = ollama.chat(
          model=MODELLO_AGENT,
          messages=cronologia,
          tools=list(STRUMENTI_DISPONIBILI.values()),
      )

      # Se l'agente vuole usare uno strumento
      if risposta.message.tool_calls:
        cronologia.append(risposta.message)

        for tool in risposta.message.tool_calls:
          nome_tool = tool.function.name
          argomenti = tool.function.arguments
          yield f"⚙️ *[Azione Agente: {nome_tool}({argomenti})]*\n\n"

          funzione = STRUMENTI_DISPONIBILI.get(nome_tool)
          if funzione:
            output_tool = funzione(**argomenti)
          else:
            output_tool = "Strumento non trovato."

          # Passa il risultato del tool all'agente
          cronologia.append({
              "role": "tool",
              "content": str(output_tool),
          })

        # Passo 2: L'agente elabora la risposta finale in streaming usando l'output del tool
        stream = ollama.chat(
            model=MODELLO_AGENT, messages=cronologia, stream=True
        )
        for chunk in stream:
          yield chunk["message"]["content"]
      else:
        # Nessun tool necessario: risponde direttamente
        yield risposta.message.content

    except Exception as e:
      yield f"\n[Errore Agente: {str(e)}]"

  return Response(stream_with_context(genera()), mimetype="text/plain")

if __name__ == "__main__":
  psutil.cpu_percent(interval=None)
  app.run(debug=True, port=5000)