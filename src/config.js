(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kinematics'));
  else root.WaveCamConfig = factory(root.WaveCamKinematics);
})(typeof self !== 'undefined' ? self : globalThis, function (kinematics) {
  'use strict';

  const DEFAULTS = {
    stageCount: 8,
    phaseShift: Math.PI / 4,
    stagePitch: 15,
    camEccentricity: 4,
    camRadius: 15,
    camThickness: 7,
    camNeckRadius: 14,
    camEndFlangeRadius: 13,
    camEndFlangeThickness: 3,
    shaftRadius: 4,
    shaftEndExtension: 14,
    squareDriveLength: 12,
    squareDriveSize: 5.2,
    endClearanceX: 17,
    housingWall: 3,
    housingDepth: 70,
    baseThickness: 4,
    shaftAxisZ: 27,
    endWallHeight: 62,
    guidePlateZ: 54,
    guidePlateThickness: 4,
    guidePlateDepth: 60,
    guidePostWidthX: 6,
    guidePostWidthY: 6,
    guidePostEndInset: 6,
    guidePegSize: 3,
    guidePegHeight: 3,
    followerThicknessX: 5,
    followerStemWidthY: 8,
    followerFootWidthX: 5,
    followerFootWidthY: 14,
    followerFootHeight: 5,
    followerHeight: 60,
    followerSlotWidthY: 3,
    followerSlotBottomZ: 12,
    followerSlotTopZ: 42,
    followerTopWidthY: 14,
    followerTopHeight: 8,
    crankHubLength: 12,
    crankHubHalfWidth: 9,
    crankArmThicknessX: 6,
    crankArmWidthY: 8,
    crankArmLength: 18,
    crankGripLength: 24,
    crankGripWidthY: 10,
    crankGripHeightZ: 8,
    tabletopClearance: 4,
    omega: 1,
    fdmClearance: 0.4,
    structuralWall: 2.4,
    bedWidth: 180,
    bedDepth: 180,
    printHeightMax: 180,
    meshSegments: 64
  };

  const NUMERIC_KEYS = Object.keys(DEFAULTS);

  function stageCenters(cfg) {
    const centers = [];
    for (let k = 0; k < cfg.stageCount; k += 1) centers.push((k - (cfg.stageCount - 1) / 2) * cfg.stagePitch);
    return centers;
  }

  function derive(cfg) {
    cfg.stageCount = Math.round(cfg.stageCount);
    cfg.meshSegments = Math.round(cfg.meshSegments);
    cfg.camSpanX = (cfg.stageCount - 1) * cfg.stagePitch + cfg.camThickness;
    cfg.innerX = cfg.camSpanX + 2 * cfg.endClearanceX;
    cfg.housingX = cfg.innerX + 2 * cfg.housingWall;
    cfg.housingY = cfg.housingDepth;
    cfg.housingZ = cfg.endWallHeight;
    cfg.shaftLength = cfg.housingX + 2 * cfg.shaftEndExtension;
    cfg.channelWidthX = cfg.followerThicknessX + 2 * cfg.fdmClearance;
    cfg.channelWidthY = cfg.followerStemWidthY + 2 * cfg.fdmClearance;
    cfg.bearingNotchWidth = 2 * (cfg.shaftRadius + cfg.fdmClearance);
    cfg.crankSocketWidth = cfg.squareDriveSize + 2 * cfg.fdmClearance;
    cfg.crankAxialLength = cfg.crankArmThicknessX + cfg.crankGripLength;
    cfg.camEmbedment = cfg.camRadius - cfg.shaftRadius - cfg.camEccentricity;
    cfg.guideWebX = cfg.stageCount > 1 ? cfg.stagePitch - cfg.channelWidthX : Infinity;
    cfg.guideSideWallY = (cfg.guidePlateDepth - cfg.channelWidthY) / 2;
    cfg.followerSlotSideWall = (cfg.followerStemWidthY - cfg.followerSlotWidthY) / 2;
    cfg.crankSocketWall = cfg.crankHubHalfWidth - cfg.crankSocketWidth / 2;
    cfg.footToGuideClearance = cfg.guidePlateZ - (cfg.shaftAxisZ + cfg.camRadius + cfg.camEccentricity + cfg.followerFootHeight);
    cfg.guidePlateWidthX = cfg.innerX - 2 * cfg.fdmClearance;
    cfg.guidePostX = cfg.innerX / 2 - cfg.guidePostWidthX / 2 - cfg.guidePostEndInset;
    cfg.guidePostY = cfg.guidePlateDepth / 2 - cfg.guidePostWidthY / 2 - 3;
    cfg.guidePegHoleWidth = cfg.guidePegSize + 2 * cfg.fdmClearance;
    cfg.guidePostToFootY = (cfg.guidePostY - cfg.guidePostWidthY / 2) - cfg.followerFootWidthY / 2;
    cfg.guidePostSeatLedge = (Math.min(cfg.guidePostWidthX, cfg.guidePostWidthY) - cfg.guidePegHoleWidth) / 2;
    cfg.crankHousingWallGap = cfg.shaftEndExtension - cfg.squareDriveLength;
    cfg.crankSweepRadius = Math.max(
      Math.SQRT2 * cfg.crankHubHalfWidth,
      Math.hypot(cfg.crankArmLength + 2, cfg.crankArmWidthY / 2),
      Math.hypot(cfg.crankArmLength + cfg.crankGripHeightZ - 4, cfg.crankGripWidthY / 2)
    );
    cfg.crankTabletopClearance = cfg.shaftAxisZ - cfg.crankSweepRadius;
    cfg.stageCenters = stageCenters(cfg);
    return cfg;
  }

  function positive(cfg, key) {
    if (!(cfg[key] > 0)) throw new Error(key + ' must be positive');
  }

  function validateConfig(cfg) {
    for (const key of NUMERIC_KEYS) {
      if (!Number.isFinite(cfg[key])) throw new Error(key + ' must be finite');
    }
    if (!Number.isInteger(cfg.stageCount) || cfg.stageCount < 4 || cfg.stageCount > 8) throw new Error('stageCount must be an integer from 4 through 8 for the default 180 mm bed and printer-height envelope');
    for (const key of NUMERIC_KEYS) {
      if (!['omega'].includes(key)) positive(cfg, key);
    }
    if (!(cfg.phaseShift > 0 && cfg.phaseShift <= Math.PI)) throw new Error('phaseShift must be in the interval (0, pi] radians');
    if (!(cfg.omega > 0)) throw new Error('omega must be positive');
    if (!(cfg.fdmClearance >= 0.35)) throw new Error('fdmClearance must be at least 0.35 mm');
    if (!(cfg.structuralWall >= 2.4)) throw new Error('structuralWall must be at least 2.4 mm');
    if (!(cfg.housingWall >= cfg.structuralWall)) throw new Error('housing wall is below the structural minimum');
    if (!(cfg.baseThickness >= cfg.structuralWall)) throw new Error('base thickness is below the structural minimum');
    if (!(cfg.guidePlateThickness >= cfg.structuralWall)) throw new Error('guide plate thickness is below the structural minimum');
    if (!(cfg.camEmbedment >= cfg.structuralWall)) throw new Error('cam embedment around the shaft is below the structural minimum');
    if (!(cfg.guideWebX >= cfg.structuralWall)) throw new Error('guide-channel x webs are below the structural minimum');
    if (!(cfg.guideSideWallY >= cfg.structuralWall)) throw new Error('guide-channel y side walls are below the structural minimum');
    if (!(cfg.followerSlotSideWall >= cfg.structuralWall)) throw new Error('follower slot side walls are below the structural minimum');
    if (!(cfg.crankSocketWall >= cfg.structuralWall)) throw new Error('crank socket walls are below the structural minimum');
    if (!(Math.abs(cfg.followerFootWidthX - cfg.followerThicknessX) < 1e-9)) throw new Error('flat-plate follower foot width x must equal follower thickness x');
    if (!(cfg.camNeckRadius < cfg.camRadius && cfg.camNeckRadius > cfg.shaftRadius)) throw new Error('cam neck radius must lie between shaft radius and cam radius');
    if (!(cfg.camEndFlangeRadius > cfg.shaftRadius && cfg.camEndFlangeRadius < cfg.camRadius)) throw new Error('cam end flange radius must lie between shaft radius and cam radius');
    if (!(cfg.camEndFlangeThickness >= cfg.structuralWall)) throw new Error('cam end flange thickness is below the structural minimum');
    if (!(cfg.crankAxialLength >= cfg.crankHubLength)) throw new Error('crank axial length must cover the socket hub length');
    if (!(cfg.guidePostWidthX >= cfg.structuralWall && cfg.guidePostWidthY >= cfg.structuralWall)) throw new Error('guide post cross-section is below the structural minimum');
    if (!(cfg.guidePegSize >= cfg.structuralWall && cfg.guidePegHeight >= cfg.structuralWall)) throw new Error('guide peg dimensions are below the structural minimum');
    if (!(cfg.guidePostToFootY >= cfg.fdmClearance)) throw new Error('guide posts violate the moving follower-foot clearance envelope');
    if (!(cfg.guidePostSeatLedge >= 1)) throw new Error('guide plate seat ledge must be at least 1 mm wide around each peg hole');
    if (!(cfg.guidePostX - cfg.guidePostWidthX / 2 > Math.max(...cfg.stageCenters.map(Math.abs)) + cfg.followerFootWidthX / 2 + cfg.fdmClearance)) throw new Error('guide posts violate the moving follower-foot x clearance envelope');
    if (!(cfg.footToGuideClearance >= cfg.fdmClearance)) throw new Error('follower foot can violate the guide-plate clearance envelope');
    if (!(cfg.crankArmLength + cfg.crankGripHeightZ - 4 > 0)) throw new Error('crank grip radial extent must be positive');
    if (!(cfg.crankTabletopClearance >= cfg.tabletopClearance)) throw new Error('crank sweep violates the tabletop clearance envelope');
    if (!(cfg.camRadius > cfg.camEccentricity + cfg.shaftRadius)) throw new Error('cam circle must contain the shaft circle with positive material all around');
    if (!(cfg.squareDriveSize * Math.SQRT1_2 < cfg.shaftRadius)) throw new Error('square drive end must remain inside the round shaft transition');
    if (!(cfg.followerFootWidthX < cfg.stagePitch)) throw new Error('follower feet must not overlap adjacent stages');
    if (!(cfg.channelWidthX < cfg.stagePitch)) throw new Error('guide channels overlap adjacent stages');
    if (!(cfg.housingX <= cfg.bedWidth && cfg.housingY <= cfg.bedDepth)) throw new Error('housing does not fit the configured bed envelope');
    if (!(cfg.shaftLength <= cfg.printHeightMax)) throw new Error('vertical camshaft print height exceeds the configured printer height limit');
    if (!(cfg.crankHousingWallGap >= 2)) throw new Error('crank axial gap to the housing wall must be at least 2 mm');
    const pressure = kinematics.pressureReport(cfg);
    if (!pressure.pass) throw new Error('conservative pressure-angle bound is not below 30 degrees');
    cfg.pressureReport = pressure;
    return cfg;
  }

  function normalizeConfig(input) {
    const src = input || {};
    const cfg = {};
    for (const key of NUMERIC_KEYS) cfg[key] = src[key] === undefined ? DEFAULTS[key] : Number(src[key]);
    if (src.phaseShift === undefined && src.stageCount !== undefined) cfg.phaseShift = Math.PI * 2 / Number(src.stageCount);
    derive(cfg);
    return validateConfig(cfg);
  }

  function clearanceReport(cfg) {
    const checks = [
      { name: 'FDM clearance', value: cfg.fdmClearance, minimum: 0.35, pass: cfg.fdmClearance >= 0.35 },
      { name: 'housing wall', value: cfg.housingWall, minimum: cfg.structuralWall, pass: cfg.housingWall >= cfg.structuralWall },
      { name: 'base thickness', value: cfg.baseThickness, minimum: cfg.structuralWall, pass: cfg.baseThickness >= cfg.structuralWall },
      { name: 'guide plate thickness', value: cfg.guidePlateThickness, minimum: cfg.structuralWall, pass: cfg.guidePlateThickness >= cfg.structuralWall },
      { name: 'cam embedment around shaft', value: cfg.camEmbedment, minimum: cfg.structuralWall, pass: cfg.camEmbedment >= cfg.structuralWall },
      { name: 'guide x web', value: cfg.guideWebX, minimum: cfg.structuralWall, pass: cfg.guideWebX >= cfg.structuralWall },
      { name: 'guide y side wall', value: cfg.guideSideWallY, minimum: cfg.structuralWall, pass: cfg.guideSideWallY >= cfg.structuralWall },
      { name: 'follower slot side wall', value: cfg.followerSlotSideWall, minimum: cfg.structuralWall, pass: cfg.followerSlotSideWall >= cfg.structuralWall },
      { name: 'crank socket wall', value: cfg.crankSocketWall, minimum: cfg.structuralWall, pass: cfg.crankSocketWall >= cfg.structuralWall },
      { name: 'moving foot-to-guide clearance', value: cfg.footToGuideClearance, minimum: cfg.fdmClearance, pass: cfg.footToGuideClearance >= cfg.fdmClearance },
      { name: 'crank tabletop sweep clearance', value: cfg.crankTabletopClearance, minimum: cfg.tabletopClearance, pass: cfg.crankTabletopClearance >= cfg.tabletopClearance },
      { name: 'housing bed width fit', value: cfg.housingX, maximum: cfg.bedWidth, pass: cfg.housingX <= cfg.bedWidth },
      { name: 'housing bed depth fit', value: cfg.housingY, maximum: cfg.bedDepth, pass: cfg.housingY <= cfg.bedDepth },
      { name: 'guide post to moving foot clearance', value: cfg.guidePostToFootY, minimum: cfg.fdmClearance, pass: cfg.guidePostToFootY >= cfg.fdmClearance },
      { name: 'camshaft print height fit', value: cfg.shaftLength, maximum: cfg.printHeightMax, pass: cfg.shaftLength <= cfg.printHeightMax },
      { name: 'crank housing wall gap', value: cfg.crankHousingWallGap, minimum: 2, pass: cfg.crankHousingWallGap >= 2 },
      { name: 'guide plate seat ledge', value: cfg.guidePostSeatLedge, minimum: 1, pass: cfg.guidePostSeatLedge >= 1 }
    ];
    return { pass: checks.every(c => c.pass), checks };
  }

  return { DEFAULTS, normalizeConfig, validateConfig, clearanceReport, stageCenters, derive };
});
