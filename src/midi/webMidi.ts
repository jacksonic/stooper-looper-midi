import { MidiActivityLog, MidiDeviceInfo } from '../types/music';
import { midiToNoteName } from '../utils/musicTheory';

export type MidiMessageCallback = (event: {
  type: 'noteOn' | 'noteOff' | 'cc' | 'pitch';
  channel: number;
  data1: number;
  data2: number;
  log: MidiActivityLog;
}) => void;

export interface WebMidiStatus {
  supported: boolean;
  connected: boolean;
  error: string | null;
  inputs: MidiDeviceInfo[];
  outputs: MidiDeviceInfo[];
}

export class WebMidiManager {
  private access: MIDIAccess | null = null;
  private selectedInputId: string | 'all' = 'all';
  private selectedOutputId: string | null = null;
  private channelFilter: number | 'all' = 'all';
  private onMessageCb: MidiMessageCallback | null = null;
  private onStatusCb: ((status: WebMidiStatus) => void) | null = null;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public setCallbacks(
    onMessage: MidiMessageCallback,
    onStatus: (status: WebMidiStatus) => void
  ) {
    this.onMessageCb = onMessage;
    this.onStatusCb = onStatus;
  }

  public setSelectedInput(id: string | 'all') {
    this.selectedInputId = id;
    this.bindInputListeners();
  }

  public setSelectedOutput(id: string | null) {
    this.selectedOutputId = id;
  }

  public setChannelFilter(channel: number | 'all') {
    this.channelFilter = channel;
  }

  public async connect(): Promise<WebMidiStatus> {
    if (!this.isSupported()) {
      const status: WebMidiStatus = {
        supported: false,
        connected: false,
        error: 'Web MIDI API is not available in this browser. Chrome, Edge, or Opera over HTTPS is required.',
        inputs: [],
        outputs: [],
      };
      this.onStatusCb?.(status);
      return status;
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => {
        this.bindInputListeners();
        this.emitStatus(null);
      };
      this.bindInputListeners();
      const status = this.getStatus(null);
      this.onStatusCb?.(status);
      return status;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'MIDI permission denied or blocked by browser context.';
      const status: WebMidiStatus = {
        supported: true,
        connected: false,
        error: msg,
        inputs: [],
        outputs: [],
      };
      this.onStatusCb?.(status);
      return status;
    }
  }

  private getStatus(error: string | null): WebMidiStatus {
    if (!this.access) {
      return {
        supported: this.isSupported(),
        connected: false,
        error,
        inputs: [],
        outputs: [],
      };
    }

    const inputs: MidiDeviceInfo[] = [];
    this.access.inputs.forEach((input) => {
      inputs.push({
        id: input.id,
        name: input.name || 'MIDI Input',
        manufacturer: input.manufacturer || 'Generic',
        state: input.state === 'connected' ? 'connected' : 'disconnected',
        type: 'input',
      });
    });

    const outputs: MidiDeviceInfo[] = [];
    this.access.outputs.forEach((output) => {
      outputs.push({
        id: output.id,
        name: output.name || 'MIDI Output',
        manufacturer: output.manufacturer || 'Generic',
        state: output.state === 'connected' ? 'connected' : 'disconnected',
        type: 'output',
      });
    });

    return {
      supported: true,
      connected: true,
      error,
      inputs,
      outputs,
    };
  }

  private emitStatus(error: string | null) {
    this.onStatusCb?.(this.getStatus(error));
  }

  private bindInputListeners() {
    if (!this.access) return;
    this.access.inputs.forEach((input) => {
      input.onmidimessage = null;
      if (this.selectedInputId === 'all' || this.selectedInputId === input.id) {
        input.onmidimessage = (ev: MIDIMessageEvent) => this.handleMidiMessage(ev);
      }
    });
  }

  private handleMidiMessage(ev: MIDIMessageEvent) {
    const data = ev.data;
    if (!data || data.length < 2) return;
    const statusByte = data[0];
    const command = statusByte & 0xf0;
    const channel = (statusByte & 0x0f) + 1;

    if (this.channelFilter !== 'all' && channel !== this.channelFilter) {
      return;
    }

    const data1 = data[1];
    const data2 = data.length > 2 ? data[2] : 0;

    if (command === 0x90 && data2 > 0) {
      this.onMessageCb?.({
        type: 'noteOn',
        channel,
        data1,
        data2,
        log: {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: Date.now(),
          type: 'noteOn',
          channel,
          data1,
          data2,
          summary: `Ch${channel} Note On ${midiToNoteName(data1)} (${data2})`,
        },
      });
    } else if (command === 0x80 || (command === 0x90 && data2 === 0)) {
      this.onMessageCb?.({
        type: 'noteOff',
        channel,
        data1,
        data2: 0,
        log: {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: Date.now(),
          type: 'noteOff',
          channel,
          data1,
          data2: 0,
          summary: `Ch${channel} Note Off ${midiToNoteName(data1)}`,
        },
      });
    } else if (command === 0xb0) {
      this.onMessageCb?.({
        type: 'cc',
        channel,
        data1,
        data2,
        log: {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: Date.now(),
          type: 'cc',
          channel,
          data1,
          data2,
          summary: `Ch${channel} CC #${data1} = ${data2}`,
        },
      });
    } else if (command === 0xe0) {
      this.onMessageCb?.({
        type: 'pitch',
        channel,
        data1,
        data2,
        log: {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: Date.now(),
          type: 'pitch',
          channel,
          data1,
          data2,
          summary: `Ch${channel} Pitch Bend`,
        },
      });
    }
  }

  public sendNoteOn(midi: number, velocity: number, channel = 0) {
    if (!this.access || !this.selectedOutputId) return;
    const output = this.access.outputs.get(this.selectedOutputId);
    if (!output) return;
    const ch = Math.max(0, Math.min(15, channel));
    output.send([0x90 | ch, midi & 0x7f, Math.max(1, Math.min(127, velocity))]);
  }

  public sendNoteOff(midi: number, channel = 0) {
    if (!this.access || !this.selectedOutputId) return;
    const output = this.access.outputs.get(this.selectedOutputId);
    if (!output) return;
    const ch = Math.max(0, Math.min(15, channel));
    output.send([0x80 | ch, midi & 0x7f, 0]);
  }
}

export const webMidiManager = new WebMidiManager();
