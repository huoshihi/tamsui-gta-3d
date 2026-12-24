// Lightweight zero-dependency MQTT 3.1.1 over WebSocket (WSS) client
// Enables serverless cross-device real-time multiplayer directly on static GitHub Pages!

export type MqttStatus = 'disconnected' | 'connecting' | 'connected';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeStr(str: string): Uint8Array {
  const bytes = encoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeRemainingLength(len: number): Uint8Array {
  const out: number[] = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return new Uint8Array(out);
}

function buildPacket(header: number, payloadParts: Uint8Array[]): Uint8Array {
  let rem = 0;
  for (const p of payloadParts) rem += p.length;
  const remBytes = encodeRemainingLength(rem);
  const packet = new Uint8Array(1 + remBytes.length + rem);
  packet[0] = header;
  packet.set(remBytes, 1);
  let offset = 1 + remBytes.length;
  for (const p of payloadParts) {
    packet.set(p, offset);
    offset += p.length;
  }
  return packet;
}

export class MqttWsClient {
  private brokers: string[];
  private brokerIndex = 0;
  private clientId: string;
  private ws: WebSocket | null = null;
  private keepAliveTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private subscriptions = new Set<string>();
  private packetId = 1;
  private manualClose = false;
  public status: MqttStatus = 'disconnected';

  public onStatusChange?: (status: MqttStatus, broker: string) => void;
  public onMessage?: (topic: string, payload: string) => void;

  constructor(brokers: string[], clientId: string) {
    this.brokers = brokers;
    this.clientId = clientId;
  }

  public connect(): void {
    this.manualClose = false;
    this.openSocket();
  }

  public disconnect(): void {
    this.manualClose = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  public subscribe(topic: string): void {
    this.subscriptions.add(topic);
    if (this.status === 'connected') {
      this.sendSubscribe(topic);
    }
  }

  public unsubscribeAll(): void {
    this.subscriptions.clear();
  }

  public publish(topic: string, message: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || this.status !== 'connected') return;
    const topicBytes = encodeStr(topic);
    const msgBytes = encoder.encode(message);
    const pkt = buildPacket(0x30, [topicBytes, msgBytes]);
    this.ws.send(pkt);
  }

  private setStatus(s: MqttStatus): void {
    this.status = s;
    this.onStatusChange?.(s, this.brokers[this.brokerIndex] || '');
  }

  private clearTimers(): void {
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private openSocket(): void {
    this.clearTimers();
    const url = this.brokers[this.brokerIndex];
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(url, ['mqtt']);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      const connectTimeout = window.setTimeout(() => {
        if (this.status !== 'connected') {
          try {
            ws.close();
          } catch {
            // ignore
          }
        }
      }, 6500);

      ws.onopen = () => {
        // MQTT 3.1.1 CONNECT packet
        const protoName = encodeStr('MQTT');
        const protoHeader = new Uint8Array([4, 0x02, 0, 30]); // v3.1.1, cleanSession, keepAlive=30s
        const clientIdBytes = encodeStr(this.clientId);
        const pkt = buildPacket(0x10, [protoName, protoHeader, clientIdBytes]);
        ws.send(pkt);
      };

      ws.onmessage = (ev) => {
        const data = new Uint8Array(ev.data as ArrayBuffer);
        this.parseFrames(data, connectTimeout);
      };

      ws.onerror = () => {
        window.clearTimeout(connectTimeout);
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        this.clearTimers();
        if (this.manualClose) return;
        this.setStatus('disconnected');
        this.brokerIndex = (this.brokerIndex + 1) % this.brokers.length;
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 2800);
      };
    } catch {
      this.brokerIndex = (this.brokerIndex + 1) % this.brokers.length;
      this.reconnectTimer = window.setTimeout(() => this.openSocket(), 3200);
    }
  }

  private sendSubscribe(topic: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pid = this.packetId++;
    if (this.packetId > 65000) this.packetId = 1;
    const pidBytes = new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]);
    const topicBytes = encodeStr(topic);
    const qos = new Uint8Array([0]);
    const pkt = buildPacket(0x82, [pidBytes, topicBytes, qos]);
    this.ws.send(pkt);
  }

  private parseFrames(buf: Uint8Array, connectTimeout: number): void {
    let i = 0;
    while (i < buf.length) {
      const header = buf[i++];
      const pktType = header >> 4;
      let mult = 1;
      let remLen = 0;
      let digit = 0;
      do {
        if (i >= buf.length) return;
        digit = buf[i++];
        remLen += (digit & 0x7f) * mult;
        mult *= 128;
      } while ((digit & 0x80) !== 0);

      const end = i + remLen;
      if (end > buf.length) return;

      if (pktType === 2) {
        // CONNACK
        window.clearTimeout(connectTimeout);
        if (buf[i + 1] === 0) {
          this.setStatus('connected');
          for (const t of this.subscriptions) this.sendSubscribe(t);
          this.keepAliveTimer = window.setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
            }
          }, 22000);
        }
      } else if (pktType === 3) {
        // PUBLISH
        const qos = (header >> 1) & 0x03;
        const topicLen = (buf[i] << 8) | buf[i + 1];
        const topicStart = i + 2;
        const topic = decoder.decode(buf.subarray(topicStart, topicStart + topicLen));
        let payloadStart = topicStart + topicLen;
        if (qos > 0) payloadStart += 2;
        const payload = decoder.decode(buf.subarray(payloadStart, end));
        this.onMessage?.(topic, payload);
      }

      i = end;
    }
  }
}
