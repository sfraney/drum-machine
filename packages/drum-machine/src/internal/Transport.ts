export type TimeSignature = {
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
};

export type TransportConfig = {
  tempo: number;
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
  loopBars: number;
};

export type TransportPhase = "stopped" | "count-in" | "playing" | "paused";

export type TransportSnapshot = {
  phase: TransportPhase;
  config: TransportConfig;
  metronomeEnabled: boolean;
  bar: number;
  pulse: number;
  loopProgress: number;
  loopPositionSeconds: number;
};

export type TransportAudio = {
  readonly currentTime: number;
  scheduleClick: (time: number, accent: boolean) => void;
  cancelScheduledClicks: (afterTime: number) => void;
};

export type TransportStartTiming = {
  countInStart: number;
  loopStart: number;
  loopSeconds: number;
};

export type TransportPlaybackTiming = {
  loopStart: number;
  positionAtStart: number;
  loopSeconds: number;
};

export const defaultTransportConfig: TransportConfig = {
  tempo: 120,
  numerator: 4,
  denominator: 4,
  loopBars: 4,
};

const supportedDenominators = [2, 4, 8, 16] as const;
const schedulerIntervalMs = 25;
const scheduleAheadSeconds = 0.12;
const startLeadSeconds = 0.05;

export function getDurations(config: TransportConfig) {
  const quarterNoteSeconds = 60 / config.tempo;
  const pulseSeconds = quarterNoteSeconds * (4 / config.denominator);
  const barSeconds = pulseSeconds * config.numerator;
  return {
    pulseSeconds,
    barSeconds,
    loopSeconds: barSeconds * config.loopBars,
  };
}

export class Transport {
  private config: TransportConfig;
  private metronomeEnabled: boolean;
  private phase: TransportPhase = "stopped";
  private countInStart: number | null = null;
  private loopStart: number | null = null;
  private playbackPositionAtStart = 0;
  private savedLoopPosition = 0;
  private nextCountInPulseIndex = 0;
  private nextLoopPulseIndex = 0;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private readonly listeners = new Set<(snapshot: TransportSnapshot) => void>();

  constructor(
    private readonly audio: TransportAudio,
    config: TransportConfig = defaultTransportConfig,
    metronomeEnabled = false,
  ) {
    this.validateConfig(config);
    this.config = { ...config };
    this.metronomeEnabled = metronomeEnabled;
  }

  getSnapshot(): TransportSnapshot {
    const phase = this.getCurrentPhase();
    const { pulseSeconds, loopSeconds } = getDurations(this.config);
    let bar = 0;
    let pulse = 0;
    let loopPositionSeconds = 0;

    if (phase === "count-in" && this.countInStart !== null) {
      const countPulse = Math.floor(Math.max(0, this.audio.currentTime - this.countInStart) / pulseSeconds);
      pulse = Math.min(this.config.numerator, countPulse + 1);
    } else {
      if (phase === "playing" && this.loopStart !== null) {
        const loopElapsed = Math.max(0, this.audio.currentTime - this.loopStart);
        loopPositionSeconds = (this.playbackPositionAtStart + loopElapsed) % loopSeconds;
      } else if (phase === "paused") {
        loopPositionSeconds = this.savedLoopPosition;
      }
      const pulseIndex = Math.floor(loopPositionSeconds / pulseSeconds);
      bar = Math.floor(pulseIndex / this.config.numerator) + 1;
      pulse = (pulseIndex % this.config.numerator) + 1;
    }

    return {
      phase,
      config: { ...this.config },
      metronomeEnabled: this.metronomeEnabled,
      bar,
      pulse,
      loopProgress: loopPositionSeconds / loopSeconds,
      loopPositionSeconds,
    };
  }

  getPlaybackTiming(): TransportPlaybackTiming | null {
    const phase = this.getCurrentPhase();
    if ((phase !== "count-in" && phase !== "playing") || this.loopStart === null) return null;
    return {
      loopStart: this.loopStart,
      positionAtStart: this.playbackPositionAtStart,
      loopSeconds: getDurations(this.config).loopSeconds,
    };
  }

  subscribe(listener: (snapshot: TransportSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  setConfig(update: Partial<TransportConfig>, hasRecordings = false): void {
    if (hasRecordings) {
      throw new Error("Transport settings are locked after a recording exists");
    }
    if (this.getCurrentPhase() !== "stopped") {
      throw new Error("Stop the transport before changing its settings");
    }
    const next = { ...this.config, ...update };
    this.validateConfig(next);
    this.config = next;
    this.emit();
  }

  setMetronomeEnabled(enabled: boolean): void {
    this.metronomeEnabled = enabled;
    if (!enabled) {
      const firstLoopClick = Math.max(this.audio.currentTime, this.loopStart ?? this.audio.currentTime);
      this.audio.cancelScheduledClicks(firstLoopClick);
    }
    this.emit();
  }

  start(): void {
    if (this.phase === "paused") {
      this.beginPlayback(this.savedLoopPosition);
      return;
    }
    if (this.phase !== "stopped") return;
    this.beginPlayback(0);
  }

  startWithCountIn(): TransportStartTiming | null {
    if (this.phase !== "stopped") return null;
    this.countInStart = this.audio.currentTime + startLeadSeconds;
    this.loopStart = this.countInStart + getDurations(this.config).barSeconds;
    this.playbackPositionAtStart = 0;
    this.savedLoopPosition = 0;
    this.nextCountInPulseIndex = 0;
    this.nextLoopPulseIndex = 0;
    this.phase = "count-in";
    this.startScheduler();
    this.scheduleUpcomingPulses();
    this.emit();
    return {
      countInStart: this.countInStart,
      loopStart: this.loopStart,
      loopSeconds: getDurations(this.config).loopSeconds,
    };
  }

  stop(): void {
    if (this.phase === "stopped" || this.phase === "paused") return;
    const currentPhase = this.getCurrentPhase();
    if (currentPhase === "playing" && this.loopStart !== null) {
      const loopSeconds = getDurations(this.config).loopSeconds;
      const elapsed = Math.max(0, this.audio.currentTime - this.loopStart);
      this.savedLoopPosition = (this.playbackPositionAtStart + elapsed) % loopSeconds;
    } else {
      this.savedLoopPosition = 0;
    }
    this.audio.cancelScheduledClicks(this.audio.currentTime);
    this.clearScheduler();
    this.phase = "paused";
    this.countInStart = null;
    this.loopStart = null;
    this.emit();
  }

  reset(): void {
    this.audio.cancelScheduledClicks(this.audio.currentTime);
    this.clearScheduler();
    this.phase = "stopped";
    this.countInStart = null;
    this.loopStart = null;
    this.playbackPositionAtStart = 0;
    this.savedLoopPosition = 0;
    this.nextCountInPulseIndex = 0;
    this.nextLoopPulseIndex = 0;
    this.emit();
  }

  dispose(): void {
    this.clearScheduler();
    this.listeners.clear();
  }

  private getCurrentPhase(): TransportPhase {
    if (this.phase === "stopped" || this.phase === "paused") return this.phase;
    if (this.phase === "playing") return "playing";
    if (this.loopStart === null) return "stopped";
    return this.audio.currentTime < this.loopStart ? "count-in" : "playing";
  }

  private scheduleUpcomingPulses(): void {
    if (this.loopStart === null) return;
    const { pulseSeconds } = getDurations(this.config);
    const horizon = this.audio.currentTime + scheduleAheadSeconds;
    if (this.countInStart !== null) {
      while (this.nextCountInPulseIndex < this.config.numerator) {
        const time = this.countInStart + this.nextCountInPulseIndex * pulseSeconds;
        if (time > horizon) break;
        this.audio.scheduleClick(time, this.nextCountInPulseIndex === 0);
        this.nextCountInPulseIndex += 1;
      }
    }

    while (true) {
      const time = this.loopStart + this.nextLoopPulseIndex * pulseSeconds - this.playbackPositionAtStart;
      if (time > horizon) break;
      if (this.metronomeEnabled) {
        this.audio.scheduleClick(time, this.nextLoopPulseIndex % this.config.numerator === 0);
      }
      this.nextLoopPulseIndex += 1;
    }
  }

  private beginPlayback(positionSeconds: number): void {
    this.phase = "playing";
    this.countInStart = null;
    this.loopStart = this.audio.currentTime + startLeadSeconds;
    this.playbackPositionAtStart = positionSeconds;
    this.nextLoopPulseIndex = Math.ceil(positionSeconds / getDurations(this.config).pulseSeconds - 1e-9);
    this.startScheduler();
    this.scheduleUpcomingPulses();
    this.emit();
  }

  private startScheduler(): void {
    this.clearScheduler();
    this.scheduler = setInterval(() => {
      this.scheduleUpcomingPulses();
      this.emit();
    }, schedulerIntervalMs);
  }

  private validateConfig(config: TransportConfig): void {
    if (!Number.isInteger(config.tempo) || config.tempo < 40 || config.tempo > 240) {
      throw new Error("Tempo must be between 40 and 240 BPM");
    }
    if (!Number.isInteger(config.numerator) || config.numerator < 1 || config.numerator > 12) {
      throw new Error("Time signature numerator must be between 1 and 12");
    }
    if (!supportedDenominators.includes(config.denominator)) {
      throw new Error("Time signature denominator must be 2, 4, 8, or 16");
    }
    if (!Number.isInteger(config.loopBars) || config.loopBars < 1 || config.loopBars > 4) {
      throw new Error("Loop length must be between 1 and 4 bars");
    }
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private clearScheduler(): void {
    if (this.scheduler !== null) {
      clearInterval(this.scheduler);
      this.scheduler = null;
    }
  }
}
