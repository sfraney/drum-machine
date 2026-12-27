import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const engineMock = vi.hoisted(() => ({
  initialize: vi.fn<() => Promise<void>>(),
  playSample: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock("./audio/AudioEngine", () => ({
  AudioEngine: class {
    initialize = engineMock.initialize;
    playSample = engineMock.playSample;
    dispose = engineMock.dispose;
  },
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  engineMock.initialize.mockReset().mockResolvedValue();
  engineMock.playSample.mockReset();
  engineMock.dispose.mockReset();
});

describe("App audio setup and pads", () => {
  it("keeps pads disabled while loading, then enables them", async () => {
    let finishInitialization!: () => void;
    engineMock.initialize.mockReturnValueOnce(new Promise<void>((resolve) => {
      finishInitialization = resolve;
    }));
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(screen.getByRole("status")).toHaveTextContent("Loading samples…");
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeDisabled();

    finishInitialization();
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeEnabled();
  });

  it("shows an initialization error and retries successfully", async () => {
    engineMock.initialize
      .mockRejectedValueOnce(new Error("kick: request failed (offline)"))
      .mockResolvedValueOnce();
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("kick: request failed (offline)");
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Retry audio setup" }));
    expect(await screen.findByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Kick" })).toBeEnabled();
    expect(engineMock.initialize).toHaveBeenCalledTimes(2);
  });

  it("sends a pad hit to the engine", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Enable audio" }));
    await user.click(await screen.findByRole("button", { name: "Play Kick" }));

    expect(engineMock.playSample).toHaveBeenCalledWith("kick");
  });
});
