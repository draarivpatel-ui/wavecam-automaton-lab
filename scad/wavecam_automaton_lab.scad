// WaveCamAutomatonLab — parametric traveling-wave camshaft kinetic sculpture kit
// CAD/software model only. No external OpenSCAD libraries are required.

part = "assembly"; // assembly, camshaft, follower, housing, guideplate, crank
stage_count = 8;
phase_shift_deg = 360 / stage_count;
stage_pitch = 15;
cam_eccentricity = 4;
cam_radius = 15;
cam_thickness = 7;
shaft_radius = 4;
shaft_end_extension = 12;
square_drive_length = 12;
square_drive_size = 5.2;
end_clearance_x = 18;
housing_wall = 3;
housing_depth = 70;
base_thickness = 4;
shaft_axis_z = 27;
end_wall_height = 62;
guide_plate_z = 54;
guide_plate_thickness = 4;
guide_plate_depth = 60;
follower_thickness_x = 5;
follower_stem_width_y = 8;
follower_foot_width_x = 5;
follower_foot_width_y = 14;
follower_foot_height = 5;
follower_height = 60;
follower_slot_width_y = 3;
follower_slot_bottom_z = 12;
follower_slot_top_z = 42;
follower_top_width_y = 14;
follower_top_height = 8;
crank_hub_length = 12;
crank_hub_half_width = 9;
crank_arm_thickness_x = 6;
crank_arm_width_y = 8;
crank_arm_length = 18;
crank_grip_length = 24;
crank_grip_width_y = 10;
crank_grip_height_z = 8;
omega_deg = 20; // display pose only, degrees of shaft rotation
fdm_clearance = 0.4;
fn = 96;

cam_span_x = (stage_count - 1) * stage_pitch + cam_thickness;
inner_x = cam_span_x + 2 * end_clearance_x;
housing_x = inner_x + 2 * housing_wall;
shaft_length = housing_x + 2 * shaft_end_extension;
channel_width_x = follower_thickness_x + 2 * fdm_clearance;
channel_width_y = follower_stem_width_y + 2 * fdm_clearance;
bearing_notch_width = 2 * (shaft_radius + fdm_clearance);
bearing_notch_half = bearing_notch_width / 2;
bearing_notch_bottom = shaft_axis_z - shaft_radius;
crank_socket_width = square_drive_size + 2 * fdm_clearance;

function stage_x(k) = (k - (stage_count - 1) / 2) * stage_pitch;
function cam_dy(k) = cam_eccentricity * cos(-k * phase_shift_deg);
function cam_dz(k) = cam_eccentricity * sin(-k * phase_shift_deg);
function follower_lift(k) = cam_eccentricity * sin(omega_deg - k * phase_shift_deg);

module bx(x0, x1, y0, y1, z0, z1) {
  translate([x0, y0, z0]) cube([x1 - x0, y1 - y0, z1 - z0]);
}

module camshaft() {
  union() {
    rotate([0, 90, 0]) cylinder(h=shaft_length, r=shaft_radius, center=true, $fn=fn);
    for (k = [0:stage_count - 1]) {
      translate([stage_x(k), cam_dy(k), cam_dz(k)])
        rotate([0, 90, 0]) cylinder(h=cam_thickness, r=cam_radius, center=true, $fn=fn);
    }
    translate([shaft_length / 2 - square_drive_length / 2, 0, 0])
      cube([square_drive_length, square_drive_size, square_drive_size], center=true);
  }
}

module follower() {
  xs = follower_thickness_x / 2;
  xf = follower_foot_width_x / 2;
  ys = follower_stem_width_y / 2;
  yf = follower_foot_width_y / 2;
  yt = follower_top_width_y / 2;
  difference() {
    union() {
      bx(-xf, xf, -yf, yf, 0, follower_foot_height);
      bx(-xs, xs, -ys, ys, follower_foot_height - 1, follower_height - follower_top_height + 1);
      bx(-xs, xs, -yt, yt, follower_height - follower_top_height, follower_height);
    }
    bx(-xs - 0.5, xs + 0.5, -follower_slot_width_y / 2, follower_slot_width_y / 2, follower_slot_bottom_z, follower_slot_top_z);
  }
}

module housing() {
  xo = housing_x / 2;
  xi = inner_x / 2;
  yo = housing_depth / 2;
  gd = guide_plate_depth / 2;
  overlap = 1;
  difference() {
    union() {
      bx(-xo, xo, -yo, yo, 0, base_thickness);
      bx(-xo, -xi, -yo, yo, 0, end_wall_height);
      bx(xi, xo, -yo, yo, 0, end_wall_height);
      bx(-xi - overlap, xi + overlap, yo - housing_wall, yo, base_thickness, 14);
      bx(-xi - overlap, xi + overlap, -yo, -yo + housing_wall, base_thickness, 14);
      for (sx = [-1, 1]) for (sy = [-1, 1]) {
        px = sx * (inner_x / 2 - 9);
        py = sy * (guide_plate_depth / 2 - 6);
        bx(px - 3, px + 3, py - 3, py + 3, base_thickness, guide_plate_z);
        bx(px - 1.5, px + 1.5, py - 1.5, py + 1.5, guide_plate_z, guide_plate_z + 3);
      }
    }
    bx(-xo - 0.1, -xi + 0.1, -bearing_notch_half, bearing_notch_half, bearing_notch_bottom, end_wall_height + 0.1);
    bx(xi - 0.1, xo + 0.1, -bearing_notch_half, bearing_notch_half, bearing_notch_bottom, end_wall_height + 0.1);
  }
}

module crank() {
  hh = crank_hub_half_width;
  sh = crank_socket_width / 2;
  ax0 = 2;
  ax1 = ax0 + crank_arm_thickness_x;
  ay = crank_arm_width_y / 2;
  az1 = crank_arm_length + 2;
  gy = crank_grip_width_y / 2;
  gz0 = az1 - 6;
  gz1 = gz0 + crank_grip_height_z;
  difference() {
    union() {
      bx(0, crank_arm_thickness_x + crank_grip_length, -hh, hh, -hh, hh);
      bx(0, crank_arm_thickness_x + crank_grip_length, -ay, ay, hh - 3, az1);
      bx(0, crank_arm_thickness_x + crank_grip_length, -gy, gy, gz0, gz1);
    }
    bx(-0.1, crank_arm_thickness_x + crank_grip_length + 0.1, -sh, sh, -sh, sh);
  }
}

module guideplate() {
  hx = (inner_x - 2 * fdm_clearance) / 2;
  hd = guide_plate_depth / 2;
  difference() {
    bx(-hx, hx, -hd, hd, 0, guide_plate_thickness);
    for (k = [0:stage_count - 1]) {
      bx(stage_x(k) - channel_width_x / 2, stage_x(k) + channel_width_x / 2,
         -channel_width_y / 2, channel_width_y / 2,
         -0.1, guide_plate_thickness + 0.1);
    }
    for (sx = [-1, 1]) for (sy = [-1, 1]) {
      px = sx * (inner_x / 2 - 9);
      py = sy * (guide_plate_depth / 2 - 6);
      bx(px - 1.9, px + 1.9, py - 1.9, py + 1.9, -0.1, guide_plate_thickness + 0.1);
    }
  }
}

module assembly() {
  color([0.72, 0.78, 0.86]) housing();
  color([0.55, 0.62, 0.72]) translate([0, 0, guide_plate_z]) guideplate();
  color([0.9, 0.38, 0.16]) translate([0, 0, shaft_axis_z]) rotate([omega_deg, 0, 0]) camshaft();
  for (k = [0:stage_count - 1]) {
    color([0.15 + 0.08 * k, 0.42, 0.86])
      translate([stage_x(k), 0, shaft_axis_z + cam_radius + follower_lift(k)]) follower();
  }
  color([0.25, 0.72, 0.42])
    translate([shaft_length / 2 - square_drive_length + 2, 0, shaft_axis_z]) rotate([omega_deg, 0, 0]) crank();
}

if (part == "camshaft") camshaft();
else if (part == "follower") follower();
else if (part == "housing") housing();
else if (part == "guideplate") guideplate();
else if (part == "crank") crank();
else assembly();
