/*
 * Reference data: gases, outgassing and permeation of materials, pumps,
 * structural materials and vacuum ranges.
 *
 * Unless noted otherwise the values come from "Vacuum Science and Technology"
 * (B. Suurmeijer, T. Mulder, J. Verhoeven; High Tech Institute, 2016/2021):
 *   gases          Appendix B, tables B.7–B.9, table 1.1
 *   outgassing     figures 10.1 and 10.2, Appendix D, table 10.1
 *   permeation     table 10.2, figure 10.3, Appendix D, §4.11.1, exercise 4-8
 *   pumps          "Properties of …" tables in chapter 4
 *   seal limits    §9.2.1, Appendix D
 * Structural properties are typical handbook values (not from the book).
 * All values in SI units.
 */
(function (root) {
  'use strict';

  /*
   * M: molar mass [kg/mol]; lam0: mean free path at 1 Pa and 0 °C [m] (table B.8);
   * eta: viscosity at 20 °C [Pa·s] (table B.9); kappa: cp/cv.
   * Air: λ from table 1.1 (6.7 mm at 20 °C and 1 Pa), η = 1.85·10⁻⁵ Pa·s at 300 K (§3.7).
   */
  const GASES = [
    { id: 'air', name: 'Air', formula: 'air', M: 28.96e-3, lam0: 6.24e-3, eta: 1.83e-5, kappa: 1.40 },
    { id: 'N2', name: 'Nitrogen', formula: 'N₂', M: 28.013e-3, lam0: 6.14e-3, eta: 17.5e-6, kappa: 1.40 },
    { id: 'O2', name: 'Oxygen', formula: 'O₂', M: 31.999e-3, lam0: 6.55e-3, eta: 20.2e-6, kappa: 1.39 },
    { id: 'H2O', name: 'Water vapour', formula: 'H₂O', M: 18.015e-3, lam0: 6.85e-3, eta: 9.0e-6, kappa: 1.33 },
    { id: 'H2', name: 'Hydrogen', formula: 'H₂', M: 2.016e-3, lam0: 11.41e-3, eta: 8.7e-6, kappa: 1.40 },
    { id: 'He', name: 'Helium', formula: 'He', M: 4.003e-3, lam0: 17.38e-3, eta: 19.4e-6, kappa: 1.67 },
    { id: 'Ne', name: 'Neon', formula: 'Ne', M: 20.18e-3, lam0: 8.30e-3, eta: 31.1e-6, kappa: 1.67 },
    { id: 'Ar', name: 'Argon', formula: 'Ar', M: 39.948e-3, lam0: 5.79e-3, eta: 22.2e-6, kappa: 1.67 },
    { id: 'Kr', name: 'Krypton', formula: 'Kr', M: 83.80e-3, lam0: 4.55e-3, eta: 25.1e-6, kappa: 1.67 },
    { id: 'Xe', name: 'Xenon', formula: 'Xe', M: 131.29e-3, lam0: 3.48e-3, eta: 22.6e-6, kappa: 1.67 },
    { id: 'CO', name: 'Carbon monoxide', formula: 'CO', M: 28.010e-3, lam0: 5.25e-3, eta: 17.5e-6, kappa: 1.40 },
    { id: 'CO2', name: 'Carbon dioxide', formula: 'CO₂', M: 44.01e-3, lam0: 4.23e-3, eta: 14.8e-6, kappa: 1.29 },
    { id: 'CH4', name: 'Methane', formula: 'CH₄', M: 16.04e-3, lam0: 4.63e-3, eta: 10.9e-6, kappa: 1.31 },
  ];

  /*
   * Surface condition of metal walls: outgassing rate 1 h after the start of pumping
   * [Pa·m³/(s·m²)], decaying as 1/t (figure 10.1; "normal" = table 10.1).
   */
  const METAL_SURFACES = [
    { id: 'clean', name: 'Ultraclean surface', q1h: 1e-6 },
    { id: 'normal', name: 'Normally cleaned surface', q1h: 1e-5 },
    { id: 'rusty', name: 'Rusty surface', q1h: 1e-4 },
  ];

  /*
   * Outgassing library.
   *   q1h   rate 1 h after the start of pumping, unbaked [Pa·m³/(s·m²)]
   *   alpha decay exponent, q(t) = q1h·(1 h / t)^alpha
   *   baked rate after a bakeout (time independent) [Pa·m³/(s·m²)]
   *   bake  maximum bakeout temperature [°C] (null = no practical limit here)
   * Metals take q1h from the selected surface condition (figure 10.1).
   * Polymers: groups I and II of figure 10.2; ceramics and glass: curves c and d.
   */
  const OUTGASSING = [
    { id: 'ss', name: 'Stainless steel 304/316', kind: 'metal', alpha: 1, baked: 1e-9, bake: 450, note: 'App. D: 10⁻⁶–10⁻⁴ unbaked, 10⁻¹¹–10⁻⁸ baked; exercise 4-6 uses 10⁻⁹' },
    { id: 'al', name: 'Aluminium', kind: 'metal', alpha: 1, baked: 1e-10, bake: 200, note: 'App. D: ≈10⁻⁶ unbaked, ≈10⁻¹⁰ baked' },
    { id: 'cu', name: 'Copper (OFHC)', kind: 'metal', alpha: 1, baked: 3e-10, bake: 400, note: 'App. D: 10⁻⁷–10⁻⁵ unbaked, 10⁻¹¹–10⁻⁸ baked' },
    { id: 'ti', name: 'Titanium', kind: 'metal', alpha: 1, baked: 1e-10, bake: 450, note: 'App. D: < 10⁻⁹ baked' },
    { id: 'steel', name: 'Mild steel (coated)', kind: 'metal', alpha: 1, baked: 1e-8, bake: 200, note: 'Book §10.10: rusty steel outgasses strongly; protective coatings limit the bakeout' },
    { id: 'pyrex', name: 'Borosilicate glass (Pyrex)', kind: 'glass', q1h: 3e-5, alpha: 1, baked: 1e-7, bake: 400, note: 'Figure 10.2 curve d; App. D: ≈10⁻⁷ baked' },
    { id: 'quartz', name: 'Quartz', kind: 'glass', q1h: 3e-5, alpha: 1, baked: 1e-7, bake: 450, note: 'App. D: 10⁻⁸–10⁻⁶ baked' },
    { id: 'alumina', name: 'Alumina ceramic', kind: 'ceramic', q1h: 6e-5, alpha: 0.9, baked: 3e-8, bake: 450, note: 'Figure 10.2 curve c (Degussit); App. D: 10⁻⁹–10⁻⁶ baked' },
    { id: 'viton', name: 'Viton (FKM)', kind: 'polymer', q1h: 2e-4, alpha: 0.6, baked: 1e-5, bake: 150, note: 'Figure 10.2 group II; App. D: 10⁻⁵ baked; max. 150 °C under compression' },
    { id: 'ptfe', name: 'PTFE (Teflon)', kind: 'polymer', q1h: 2e-4, alpha: 0.6, baked: 1e-8, bake: 200, note: 'Figure 10.2 group II; App. D: 10⁻⁸ baked' },
    { id: 'kapton', name: 'Kapton / Vespel (polyimide)', kind: 'polymer', q1h: 2e-4, alpha: 0.6, baked: 1e-6, bake: 250, note: 'Figure 10.2 group II' },
    { id: 'epoxy', name: 'Epoxy (Torr Seal, Stycast)', kind: 'polymer', q1h: 2e-4, alpha: 0.6, baked: 1e-6, bake: 140, note: 'Figure 10.2 group II; table 10.3: Stycast 140 °C for continuous use' },
    { id: 'nbr', name: 'Perbunan (NBR)', kind: 'polymer', q1h: 5e-3, alpha: 0.85, baked: 5e-4, bake: 80, note: 'Figure 10.2 group I; max. ≈80 °C' },
    { id: 'silicone', name: 'Silicone rubber', kind: 'polymer', q1h: 5e-3, alpha: 0.85, baked: 1e-4, bake: 200, note: 'Figure 10.2 group I' },
    { id: 'custom', name: 'Custom', kind: 'custom', q1h: 1e-5, alpha: 1, baked: 1e-9, bake: null, note: '' },
  ];

  /*
   * Elastomer seals. P25: permeability for air at 25 °C [m²/s = Pa·m³·m/(s·m²·Pa)],
   * EoverR: activation temperature for P(T) = P25·exp(−E/R·(1/T − 1/298 K)) fitted to figure 10.3,
   * outg: outgassing library id of the exposed seal surface, tMax: max. temperature [°C].
   */
  const SEALS = [
    { id: 'viton', name: 'Viton (FKM)', P25: 3.5e-12, EoverR: 4800, outg: 'viton', tMax: 150, note: 'Figure 10.3 (air, 60 % RH); §4.11.1: a Ø100 mm Viton O-ring lets ≈1.5·10⁻⁷ Pa·m³/s through' },
    { id: 'nbr', name: 'Perbunan (NBR)', P25: 3e-11, EoverR: 5500, outg: 'nbr', tMax: 80, note: 'Table 10.2, figure 10.3' },
    { id: 'silicone', name: 'Silicone rubber', P25: 5e-10, EoverR: 2700, outg: 'silicone', tMax: 200, note: 'Table 10.2, figure 10.3; exercise 4-8: 10⁻⁴ Pa·m³/s per metre of O-ring' },
    { id: 'butyl', name: 'Butyl rubber (IIR)', P25: 2e-13, EoverR: 4500, outg: 'nbr', tMax: 100, note: 'Table 10.2' },
    { id: 'neoprene', name: 'Neoprene (CR)', P25: 2.1e-13, EoverR: 4500, outg: 'nbr', tMax: 80, note: 'Appendix D' },
    { id: 'ptfe', name: 'PTFE (Teflon)', P25: 2.5e-12, EoverR: 4500, outg: 'ptfe', tMax: 200, note: 'Appendix D; cold flow under compression' },
    { id: 'kalrez', name: 'Kalrez (FFKM)', P25: 3.5e-12, EoverR: 4800, outg: 'viton', tMax: 300, note: 'Appendix D: like Viton, bakeable to ≈300 °C, high water release; permeation taken as Viton' },
  ];
  // Geometry factor of an O-ring in its groove: Q per metre = P·Δp·F. F = 2 reproduces the book's
  // silicone value of exercise 4-8 and, within 1.5×, the Viton example of §4.11.1.
  const SEAL_GEOMETRY_FACTOR = 2;

  /*
   * Pumps ("Properties of …" tables, chapter 4).
   * speed: typical range (roughing [m³/h], high vacuum [L/s]); pu: ultimate pressure [Pa];
   * range: working range [Pa] (upper, lower); cross: default crossover pressure [Pa];
   * backing: maximum backing pressure [Pa] (transfer pumps that need a backing pump).
   * curve: typical speed curve, [inlet pressure Pa, S/S_nominal] pairs, interpolated in log p.
   *   Not from the book: generic shapes read from manufacturers' data sheets (rotary-vane,
   *   scroll and turbo pumps lose speed at the ends of their range, diffusion pumps overload
   *   above ≈10⁻¹ Pa, ion pumps peak near 10⁻⁴ Pa). The fall to zero at the ultimate
   *   pressure is applied separately, S·(1 − p_u/p) (7.8). No curve = constant speed.
   */
  const ROUGH_PUMPS = [
    { id: 'rv2', name: 'Rotary-vane pump, two-stage', pu: 0.1, speed: [1, 1500], range: [1e5, 5], def: 20 , curve: [[1e5, 0.9], [1e4, 1], [100, 1], [10, 0.9], [1, 0.75]] },
    { id: 'rv1', name: 'Rotary-vane pump, single-stage', pu: 2, speed: [1, 1500], range: [1e5, 50], def: 40 , curve: [[1e5, 0.9], [1e4, 1], [1000, 1], [100, 0.9], [10, 0.7]] },
    { id: 'scroll', name: 'Scroll pump', pu: 1, speed: [5, 60], range: [1e5, 5], def: 15 , curve: [[1e5, 1], [1000, 1], [100, 0.9], [10, 0.75], [1, 0.5]] },
    { id: 'screw', name: 'Screw pump', pu: 1, speed: [100, 2500], range: [1e5, 10], def: 300 , curve: [[1e5, 1], [100, 1], [10, 0.8], [1, 0.5]] },
    { id: 'claw', name: 'Roots-claw pump', pu: 2, speed: [80, 160], range: [1e5, 10], def: 100 , curve: [[1e5, 1], [1000, 1], [100, 0.8], [10, 0.5]] },
    { id: 'msroots', name: 'Multistage Roots pump', pu: 0.5, speed: [50, 1000], range: [1e5, 5], def: 100 , curve: [[1e5, 0.9], [1000, 1], [10, 1], [1, 0.8]] },
    { id: 'piston', name: 'Piston pump, four-stage', pu: 2, speed: [10, 56], range: [1e5, 50], def: 30 , curve: [[1e5, 1], [1000, 1], [100, 0.85]] },
    { id: 'diaphragm', name: 'Diaphragm pump, four-stage', pu: 50, speed: [0.25, 10], range: [1e5, 1000], def: 3 , curve: [[1e5, 1], [1e4, 0.85], [3000, 0.6]] },
    { id: 'lring', name: 'Liquid ring pump', pu: 3000, speed: [10, 30000], range: [1e5, 5000], def: 100 , curve: [[1e5, 0.8], [5e4, 1], [1e4, 0.9], [5000, 0.6]] },
    { id: 'tmpst', name: 'Turbo pumping station (TMP + backing pump)', pu: 1e-6, speed: [100, 2000], range: [1e5, 1e-5], def: 250, note: 'Approximation: the station is treated as one pump; used to rough capture pumps' },
    { id: 'custom', name: 'Custom roughing pump', pu: 1, speed: [0.1, 1e5], range: [1e5, 5], def: 20 },
  ];
  const ROOTS = { name: 'Roots pump (single-stage)', pu: 1e-2, speed: [250, 30000], range: [1e3, 0.1], curve: [[1000, 0.6], [300, 0.9], [100, 1], [1, 1], [0.1, 0.7]] };

  /*
   * gas: pumping speed per gas relative to nitrogen or air. Not from the book. Sources:
   *   turbo      H₂ 220 / N₂ 260 L/s (Pfeiffer HiPace 300)
   *   hybrid     H₂ 170 / N₂ 255 and 125 / 245 L/s (HiPace 300 M and P)
   *   cryo       water 4000, H₂ 2500, air 1500 L/s (CTI Cryo-Torr 8)
   *   ion        noble diode: H₂ 160 %, H₂O and CO₂ 100 %, N₂ 85 % of nominal (USPAS 2015)
   *   NEG        H₂ 200, CO 140, N₂ 80 L/s (SAES NEXTorr D 200-5, unsaturated)
   *   Ti film    H₂ 2.6, H₂O 7.3, CO 8.2, CO₂ 4.7, N₂ 3.5 L/s per cm² at 300 K (USPAS 2019)
   *   diffusion  H₂ 1.2–1.4 × air (Edwards, Varian catalogues)
   * No published figure found, estimated: H₂ of the drag pump, water of the turbo, hybrid, drag
   * and diffusion pumps (taken as nitrogen) and water of the NEG (taken a little below CO).
   */
  const HV_PUMPS = [
    { id: 'none', name: 'None (roughing pump only)', capture: false },
    { id: 'tmp', name: 'Turbomolecular pump', pu: 1e-8, speed: [50, 6000], range: [1, 1e-8], cross: 5, backing: 10, def: 300, capture: false, gas: { H2O: 1, H2: 0.85, air: 1, other: 1 }, curve: [[0.1, 1], [1, 0.7], [10, 0.15], [100, 0.02]] },
    { id: 'hmp', name: 'Hybrid molecular pump', pu: 1e-8, speed: [30, 4500], range: [1, 1e-8], cross: 50, backing: 100, def: 300, capture: false, gas: { H2O: 1, H2: 0.6, air: 1, other: 1 }, curve: [[1, 1], [10, 0.5], [100, 0.1]] },
    { id: 'mdp', name: 'Molecular drag pump', pu: 2e-5, speed: [8, 30], range: [10, 1e-4], cross: 10, backing: 100, def: 20, capture: false, gas: { H2O: 1, H2: 0.6, air: 1, other: 1 }, curve: [[10, 1], [100, 0.4]] },
    { id: 'diff', name: 'Diffusion pump + LN₂ trap', pu: 1e-8, speed: [50, 50000], range: [0.1, 1e-8], cross: 10, backing: 20, def: 1600, capture: false, gas: { H2O: 1, H2: 1.25, air: 1, other: 1 }, curve: [[0.01, 1], [0.1, 0.8], [1, 0.2], [10, 0.04]] },
    { id: 'cryo', name: 'Cryopump', pu: 1e-8, speed: [800, 60000], range: [0.1, 1e-8], cross: 10, def: 1500, capture: true, gas: { H2O: 2.7, H2: 1.65, air: 1, other: 1 }, curve: [[0.1, 1], [1, 0.5], [10, 0.1]] },
    { id: 'ion', name: 'Sputter-ion pump', pu: 1e-9, speed: [0.5, 500], range: [1e-4, 1e-10], cross: 1e-3, def: 300, capture: true, gas: { H2O: 1.2, H2: 1.9, air: 1, other: 1.1 }, curve: [[1e-9, 0.55], [1e-7, 0.7], [1e-6, 0.85], [1e-4, 1], [1e-2, 0.6]] },
    { id: 'neg', name: 'Non-evaporable getter (NEG)', pu: 1e-9, speed: [10, 2000], range: [1e-3, 1e-8], cross: 1e-3, def: 160, capture: true, gas: { H2O: 1.5, H2: 2.5, air: 1, other: 1.75 } },
    { id: 'tsp', name: 'Titanium sublimation pump', pu: 1e-10, speed: [100, 5000], range: [1e-1, 1e-10], cross: 1e-3, def: 1000, capture: true, gas: { H2O: 2.1, H2: 0.75, air: 1, other: 1.8 } },
    { id: 'custom', name: 'Custom high-vacuum pump', pu: 1e-7, speed: [1, 1e5], range: [1, 1e-8], cross: 5, backing: 10, def: 300, capture: false },
  ];

  /*
   * Flange library (not from the book). bore: typical inside diameter of the standard
   * tube for the flange [m]; check the data sheet of the actual part. Seals: KF and ISO-K/F
   * use an elastomer O-ring on a centring ring (Viton: up to ≈150 °C); CF (ConFlat) uses a
   * copper gasket, bakeable to ≈450 °C and suited to UHV.
   */
  const FLANGES = [
    { id: 'KF10', std: 'KF', name: 'KF10', bore: 0.010 },
    { id: 'KF16', std: 'KF', name: 'KF16', bore: 0.016 },
    { id: 'KF25', std: 'KF', name: 'KF25', bore: 0.024 },
    { id: 'KF40', std: 'KF', name: 'KF40', bore: 0.041 },
    { id: 'KF50', std: 'KF', name: 'KF50', bore: 0.052 },
    { id: 'ISO63', std: 'ISO', name: 'ISO DN63', bore: 0.070 },
    { id: 'ISO80', std: 'ISO', name: 'ISO DN80', bore: 0.083 },
    { id: 'ISO100', std: 'ISO', name: 'ISO DN100', bore: 0.102 },
    { id: 'ISO160', std: 'ISO', name: 'ISO DN160', bore: 0.153 },
    { id: 'ISO200', std: 'ISO', name: 'ISO DN200', bore: 0.213 },
    { id: 'ISO250', std: 'ISO', name: 'ISO DN250', bore: 0.261 },
    { id: 'ISO320', std: 'ISO', name: 'ISO DN320', bore: 0.318 },
    { id: 'ISO400', std: 'ISO', name: 'ISO DN400', bore: 0.400 },
    { id: 'CF16', std: 'CF', name: 'CF DN16 (1.33″)', bore: 0.016 },
    { id: 'CF40', std: 'CF', name: 'CF DN40 (2.75″)', bore: 0.038 },
    { id: 'CF63', std: 'CF', name: 'CF DN63 (4.5″)', bore: 0.063 },
    { id: 'CF100', std: 'CF', name: 'CF DN100 (6″)', bore: 0.100 },
    { id: 'CF160', std: 'CF', name: 'CF DN160 (8″)', bore: 0.150 },
    { id: 'CF200', std: 'CF', name: 'CF DN200 (10″)', bore: 0.200 },
    { id: 'CF250', std: 'CF', name: 'CF DN250 (12″)', bore: 0.250 },
  ];
  const FLANGE_STDS = [
    { id: 'KF', name: 'KF (small flange)', seal: 'Elastomer O-ring', tMax: 150 },
    { id: 'ISO', name: 'ISO-K / ISO-F', seal: 'Elastomer O-ring', tMax: 150 },
    { id: 'CF', name: 'CF (ConFlat)', seal: 'Copper gasket', tMax: 450 },
  ];
  /*
   * Flanged parts as tubes of the flange bore d (centre-line lengths, approximations of
   * catalogue parts): elbow and tee legs d + 25 mm; gate valve face to face 0.3·d + 45 mm;
   * angle valve: an elbow with a sharp bend (the valve seat narrows the flow further).
   */
  const FLANGE_PARTS = [
    { id: 'nipple', name: 'Straight tube / nipple' },
    { id: 'elbow', name: '90° elbow' },
    { id: 'tee', name: 'Tee or cross, straight through' },
    { id: 'gate', name: 'Gate valve (open)' },
    { id: 'angle', name: 'Angle valve (open)' },
  ];

  // Pressure ranges with the limits of ISO 3529-1:2019 (the book, figure 5.1, uses older ones). Lower limits [Pa].
  const RANGES = [
    { id: 'rough', name: 'Rough vacuum', lo: 1e2 },
    { id: 'fine', name: 'Fine vacuum', lo: 1e-1 },
    { id: 'high', name: 'High vacuum', lo: 1e-6 },
    { id: 'uhv', name: 'Ultra-high vacuum', lo: 1e-9 },
    { id: 'xhv', name: 'Extreme-high vacuum', lo: 0 },
  ];

  // Structural materials (typical handbook values at 20 °C): E [Pa], nu, yield Rp0.2 [Pa], outgassing id.
  const STRUCT = [
    { id: 'ss304', name: 'Stainless steel 304L', E: 193e9, nu: 0.29, Rp: 170e6, outg: 'ss' },
    { id: 'ss316', name: 'Stainless steel 316L', E: 193e9, nu: 0.29, Rp: 170e6, outg: 'ss' },
    { id: 'al6061', name: 'Aluminium 6061-T6', E: 69e9, nu: 0.33, Rp: 240e6, outg: 'al', weldRp: 110e6 },
    { id: 'al5083', name: 'Aluminium 5083-O', E: 71e9, nu: 0.33, Rp: 125e6, outg: 'al' },
    { id: 'steel', name: 'Mild steel S235', E: 210e9, nu: 0.30, Rp: 235e6, outg: 'steel' },
    { id: 'cu', name: 'Copper OFHC (annealed)', E: 115e9, nu: 0.34, Rp: 60e6, outg: 'cu' },
    { id: 'ti', name: 'Titanium grade 2', E: 105e9, nu: 0.37, Rp: 275e6, outg: 'ti' },
  ];

  const Data = { GASES, METAL_SURFACES, OUTGASSING, SEALS, SEAL_GEOMETRY_FACTOR, ROUGH_PUMPS, ROOTS, HV_PUMPS, FLANGES, FLANGE_STDS, FLANGE_PARTS, RANGES, STRUCT };
  Data.flange = (id) => FLANGES.find((f) => f.id === id) || FLANGES[3];
  Data.flangeStd = (id) => FLANGE_STDS.find((f) => f.id === id) || FLANGE_STDS[0];
  Data.gas = (id) => GASES.find((g) => g.id === id) || GASES[0];
  Data.outg = (id) => OUTGASSING.find((m) => m.id === id) || OUTGASSING[0];
  Data.seal = (id) => SEALS.find((s) => s.id === id) || SEALS[0];
  Data.rough = (id) => ROUGH_PUMPS.find((p) => p.id === id) || ROUGH_PUMPS[0];
  Data.hv = (id) => HV_PUMPS.find((p) => p.id === id) || HV_PUMPS[0];
  Data.struct = (id) => STRUCT.find((m) => m.id === id) || STRUCT[0];
  Data.surface = (id) => METAL_SURFACES.find((s) => s.id === id) || METAL_SURFACES[1];
  Data.range = (p) => RANGES.find((r) => p >= r.lo) || RANGES[RANGES.length - 1];

  if (typeof module !== 'undefined' && module.exports) module.exports = Data;
  else root.Data = Data;
})(typeof window !== 'undefined' ? window : globalThis);
