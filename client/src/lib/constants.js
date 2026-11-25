export const STAGES = ['Consultation', 'Fabric sourcing', 'Pattern drafting', 'Sewing', 'Fitting phase', 'Finishing', 'Ready']
export const STAGE_NOTE = {
  Consultation: 'We listen, sketch and agree the design.',
  'Fabric sourcing': 'Your fabrics are chosen and secured.',
  'Pattern drafting': 'Your pattern is drafted to your measurements.',
  Sewing: 'The piece comes together by hand.',
  'Fitting phase': 'Try-on and refinement.',
  Finishing: 'Embellishment, pressing and quality checks.',
  Ready: 'Ready for collection or delivery.',
}
// Example options: replace with what the studio actually offers.
export const FABRICS = ['Lace', 'Satin', 'Silk', 'Crepe', 'Tulle', 'Not sure yet']
export const SILHOUETTES = ['A-line', 'Mermaid', 'Ball gown', 'Sheath', 'Not sure yet']
export const SLEEVES = ['Sleeveless', 'Cap', 'Short', 'Three-quarter', 'Long', 'Off-shoulder']
export const BOOKING_TYPES = ['Bridal consultation', 'Custom outfit consultation', 'Ready-to-wear try-on', 'Fitting session']
export const EASE = [0.22, 1, 0.36, 1]
export const SLOTS = ['10:00', '12:00', '14:00', '16:00']
export const TAGS = ['VIP', 'Bridal', 'Aso-ebi', 'Corporate', 'Repeat']
export const PAY_METHODS = [['cash', 'Cash'], ['transfer', 'Bank transfer'], ['pos', 'POS'], ['other', 'Other']]
export const ROLES = ['Tailor', 'Cutter', 'Embroiderer', 'Finisher', 'Designer', 'Front desk']

// Measurement fields. `key` is what gets stored (older data used 'Bust', 'Waist', 'Hips'...).
// kind: 'girth' sits on the body map; 'length' is drawn as a vertical measure.
// x,y = point on the figure; side = which side the label sits on; ly = label height.
export const MEASURE_FIELDS = [
  { key: 'Head', group: 'Upper body', x: 180, y: 50, side: 'L', ly: 44 },
  { key: 'Neck', group: 'Upper body', x: 180, y: 98, side: 'R', ly: 92 },
  { key: 'Shoulder', group: 'Upper body', x: 124, y: 121, side: 'L', ly: 116 },
  { key: 'Bust', group: 'Upper body', x: 218, y: 178, side: 'R', ly: 170 },
  { key: 'Underbust', group: 'Upper body', x: 146, y: 206, side: 'L', ly: 222 },
  { key: 'Waist', group: 'Torso', x: 208, y: 238, side: 'R', ly: 240 },
  { key: 'High hip', group: 'Torso', x: 144, y: 274, side: 'L', ly: 276 },
  { key: 'Hips', label: 'Full hip', group: 'Torso', x: 226, y: 306, side: 'R', ly: 310 },
  { key: 'Thigh', group: 'Lower body', x: 143, y: 372, side: 'L', ly: 376 },
  { key: 'Knee', group: 'Lower body', x: 212, y: 452, side: 'R', ly: 452 },
  { key: 'Ankle', group: 'Lower body', x: 150, y: 598, side: 'L', ly: 590 },
  { key: 'Arm', label: 'Bicep', group: 'Arms', x: 98, y: 190, side: 'L', ly: 170 },
  { key: 'Wrist', group: 'Arms', x: 262, y: 320, side: 'R', ly: 366 },
  { key: 'Sleeve length', group: 'Arms', kind: 'length' },
  { key: 'Back length', group: 'Lengths', kind: 'length' },
  { key: 'Dress length', group: 'Lengths', kind: 'length' },
  { key: 'Inseam', group: 'Lengths', kind: 'length' },
  { key: 'Height', group: 'Lengths', kind: 'length' },
]
export const fieldLabel = (f) => f.label || f.key
export const MEASURE_KEYS = MEASURE_FIELDS.map((f) => f.key)
// Legacy export used by older code paths
export const MEASURE_FIELDS_LEGACY = ['Bust', 'Waist', 'Hips', 'Shoulder', 'Height', 'Sleeve length']
