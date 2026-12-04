(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WaveCamKinematics = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const PRESSURE_LIMIT_RAD = Math.PI / 6;

  function phase(theta, stageIndex, phaseShift) {
    return theta - stageIndex * phaseShift;
  }

  function followerPosition(eccentricity, theta, stageIndex, phaseShift) {
    return eccentricity * Math.sin(phase(theta, stageIndex, phaseShift));
  }

  function followerVelocity(eccentricity, omega, theta, stageIndex, phaseShift) {
    return eccentricity * omega * Math.cos(phase(theta, stageIndex, phaseShift));
  }

  function followerAcceleration(eccentricity, omega, theta, stageIndex, phaseShift) {
    return -eccentricity * omega * omega * Math.sin(phase(theta, stageIndex, phaseShift));
  }

  function followerJerk(eccentricity, omega, theta, stageIndex, phaseShift) {
    return -eccentricity * omega * omega * omega * Math.cos(phase(theta, stageIndex, phaseShift));
  }

  function waveNumber(phaseShift, stageSpacing) {
    if (!(phaseShift > 0) || !(stageSpacing > 0)) throw new Error('phaseShift and stageSpacing must be positive');
    return phaseShift / stageSpacing;
  }

  function phaseVelocity(omega, phaseShift, stageSpacing) {
    return omega / waveNumber(phaseShift, stageSpacing);
  }

  function phaseVelocityStagesPerSecond(omega, phaseShift) {
    if (!(phaseShift > 0)) throw new Error('phaseShift must be positive');
    return omega / phaseShift;
  }

  function waveEnvelope(cfg, theta) {
    const out = [];
    for (let k = 0; k < cfg.stageCount; k += 1) {
      const phaseValue = phase(theta, k, cfg.phaseShift);
      out.push({
        stage: k,
        x: (k - (cfg.stageCount - 1) / 2) * cfg.stagePitch,
        phase: phaseValue,
        y: followerPosition(cfg.camEccentricity, theta, k, cfg.phaseShift),
        velocity: followerVelocity(cfg.camEccentricity, cfg.omega, theta, k, cfg.phaseShift),
        acceleration: followerAcceleration(cfg.camEccentricity, cfg.omega, theta, k, cfg.phaseShift),
        jerk: followerJerk(cfg.camEccentricity, cfg.omega, theta, k, cfg.phaseShift)
      });
    }
    return out;
  }

  function equivalentPressureAngle(cfg, theta, stageIndex) {
    const ph = phase(theta, stageIndex, cfg.phaseShift);
    const numerator = Math.abs(cfg.camEccentricity * Math.cos(ph));
    const denominator = cfg.camRadius + cfg.camEccentricity * Math.sin(ph);
    if (!(denominator > 0)) throw new Error('cam pressure-angle denominator must remain positive');
    return Math.atan(numerator / denominator);
  }

  function conservativeMaxPressureAngle(cfg) {
    if (!(cfg.camRadius > cfg.camEccentricity)) throw new Error('camRadius must exceed camEccentricity');
    return Math.atan(cfg.camEccentricity / (cfg.camRadius - cfg.camEccentricity));
  }

  function sampledMaxPressureAngle(cfg, samples) {
    const count = Math.max(32, Math.round(samples || 720));
    let maxAngle = 0;
    let maxTheta = 0;
    let maxStage = 0;
    for (let s = 0; s < count; s += 1) {
      const theta = TAU * s / count;
      for (let k = 0; k < cfg.stageCount; k += 1) {
        const a = equivalentPressureAngle(cfg, theta, k);
        if (a > maxAngle) {
          maxAngle = a;
          maxTheta = theta;
          maxStage = k;
        }
      }
    }
    return { angle: maxAngle, degrees: maxAngle * 180 / Math.PI, theta: maxTheta, stage: maxStage };
  }

  function pressureAngleSeries(cfg, stageIndex, samples) {
    const count = Math.max(8, Math.round(samples || 180));
    const out = [];
    for (let s = 0; s <= count; s += 1) {
      const theta = TAU * s / count;
      const a = equivalentPressureAngle(cfg, theta, stageIndex);
      out.push({ theta, radians: a, degrees: a * 180 / Math.PI });
    }
    return out;
  }

  function pressureReport(cfg) {
    const conservative = conservativeMaxPressureAngle(cfg);
    const sampled = sampledMaxPressureAngle(cfg, 720);
    return {
      limitRadians: PRESSURE_LIMIT_RAD,
      limitDegrees: 30,
      conservativeRadians: conservative,
      conservativeDegrees: conservative * 180 / Math.PI,
      sampledRadians: sampled.angle,
      sampledDegrees: sampled.degrees,
      sampledTheta: sampled.theta,
      sampledStage: sampled.stage,
      pass: conservative < PRESSURE_LIMIT_RAD && sampled.angle < PRESSURE_LIMIT_RAD,
      note: 'Conservative radial-cam-equivalent pressure angle; an ideal flat face normal to follower translation has zero geometric pressure angle.'
    };
  }

  function kinematicReport(cfg) {
    return {
      equation: 'y_k(theta) = e sin(theta - k Delta_phi)',
      phaseShift: cfg.phaseShift,
      phaseShiftDegrees: cfg.phaseShift * 180 / Math.PI,
      waveNumberRadPerMM: waveNumber(cfg.phaseShift, cfg.stagePitch),
      phaseVelocityEquation: 'v_p = omega / k_wave, with k_wave = Delta_phi / stage spacing',
      phaseVelocityMMPerSecond: phaseVelocity(cfg.omega, cfg.phaseShift, cfg.stagePitch),
      phaseVelocityStagesPerSecond: phaseVelocityStagesPerSecond(cfg.omega, cfg.phaseShift),
      maximumSpeedMMPerSecond: Math.abs(cfg.camEccentricity * cfg.omega),
      maximumAccelerationMMPerSecond2: Math.abs(cfg.camEccentricity * cfg.omega * cfg.omega),
      maximumJerkMMPerSecond3: Math.abs(cfg.camEccentricity * cfg.omega * cfg.omega * cfg.omega),
      pressure: pressureReport(cfg)
    };
  }

  return {
    TAU,
    PRESSURE_LIMIT_RAD,
    phase,
    followerPosition,
    followerVelocity,
    followerAcceleration,
    followerJerk,
    waveNumber,
    phaseVelocity,
    phaseVelocityStagesPerSecond,
    waveEnvelope,
    equivalentPressureAngle,
    conservativeMaxPressureAngle,
    sampledMaxPressureAngle,
    pressureAngleSeries,
    pressureReport,
    kinematicReport
  };
});
