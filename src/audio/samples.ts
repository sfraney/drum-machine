export const samples = {
  crash1: "/samples/electronic/crash1.wav",
  crash2: "/samples/electronic/crash2.wav",
  hiFloorTom: "/samples/electronic/hi_floor_tom.wav",
  hiHatOpen: "/samples/electronic/hi_hat_open.wav",
  hiRackTom: "/samples/electronic/hi_rack_tom.wav",
  kick: "/samples/electronic/kick.wav",
  loFloorTom: "/samples/electronic/lo_floor_tom.wav",
  loRackTom: "/samples/electronic/lo_rack_tom.wav",
  ride: "/samples/electronic/ride.wav",
  snare: "/samples/electronic/snare.wav",
} as const;

export type SampleName = keyof typeof samples;
