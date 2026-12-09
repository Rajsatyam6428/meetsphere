export type CameraFacingMode = 'user' | 'environment';

/**
 * Switches the active video track on a MediaStream between front ('user') and
 * rear ('environment') cameras on mobile/tablet, or cycles between multiple
 * connected webcams on desktop.
 */
export async function switchCameraTrack(
  currentStream: MediaStream | null,
  currentFacing: CameraFacingMode
): Promise<{
  stream: MediaStream;
  newTrack: MediaStreamTrack;
  nextFacing: CameraFacingMode;
  switchedHardware: boolean;
}> {
  const existingVideoTrack = currentStream?.getVideoTracks()[0] || null;
  const currentDeviceId = existingVideoTrack?.getSettings()?.deviceId;
  const nextFacing: CameraFacingMode = currentFacing === 'user' ? 'environment' : 'user';

  // Stop existing video track first so mobile hardware releases the sensor
  if (existingVideoTrack) {
    existingVideoTrack.stop();
    currentStream?.removeTrack(existingVideoTrack);
  }

  let devices: MediaDeviceInfo[] = [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    devices = all.filter((d) => d.kind === 'videoinput');
  } catch {
    devices = [];
  }

  let acquired: MediaStream | null = null;
  let switchedHardware = false;

  // 1. Try exact facingMode (mobile front/rear cameras)
  try {
    acquired = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { exact: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    switchedHardware = true;
  } catch {
    // 2. If multiple video devices exist (e.g. 2 webcams on PC), cycle deviceId
    if (devices.length > 1) {
      const curIdx = devices.findIndex((d) => d.deviceId === currentDeviceId);
      const nextDev = devices[(curIdx + 1) % devices.length];
      if (nextDev?.deviceId) {
        try {
          acquired = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              deviceId: { exact: nextDev.deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
          switchedHardware = true;
        } catch {
          acquired = null;
        }
      }
    }
  }

  // 3. Fallback: try ideal facingMode or re-open default camera
  if (!acquired) {
    try {
      acquired = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: nextFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      const newSettings = acquired.getVideoTracks()[0]?.getSettings();
      switchedHardware =
        Boolean(newSettings?.deviceId && newSettings.deviceId !== currentDeviceId) ||
        newSettings?.facingMode === nextFacing;
    } catch {
      acquired = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      switchedHardware = false;
    }
  }

  const newTrack = acquired.getVideoTracks()[0];
  const targetStream = currentStream || new MediaStream();
  targetStream.addTrack(newTrack);

  return {
    stream: targetStream,
    newTrack,
    nextFacing: switchedHardware ? nextFacing : currentFacing,
    switchedHardware,
  };
}
