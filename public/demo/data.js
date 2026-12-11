// Content shared by the world and the phone app. Categories and colours are the real GEODHA app's.
export const CATS = [
  { id: 'littering', label: 'Litter', color: '#f97316', dept: 'Solid Waste Management: ward sweeping team' },
  { id: 'open_dump', label: 'Dump', color: '#dc2626', dept: 'Solid Waste Management: black spot clearance' },
  { id: 'construction_debris', label: 'Debris', color: '#7c3aed', dept: 'Engineering: construction and demolition waste' },
  { id: 'plant_waste', label: 'Plant', color: '#16a34a', dept: 'Solid Waste Management: garden waste pickup' },
  { id: 'open_burning', label: 'Burning', color: '#b91c1c', dept: 'Health and environment: burning complaints' },
  { id: 'other', label: 'Other', color: '#6b7280', dept: 'Ward office' },
];
export const cat = (id) => CATS.find((c) => c.id === id);
export const GENERIC = {
  littering: 'Litter is scattered in the open here.',
  open_dump: 'Mixed waste has been dumped in the open, forming a black spot.',
  construction_debris: 'Construction debris has been dumped here.',
  plant_waste: 'Garden and plant waste has been dumped here.',
  open_burning: 'Waste is being burned in the open here.',
  other: 'A waste problem has been spotted here.',
};
export const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']];
// x, z positions on the island; truck routes run along the roads from the ward office's parking.
export const DEPOT = [9.8, -1.6];
export const SPOTS = [
  { n: 1, card: null, cat: 'littering', ai: 'littering', conf: 91, size: 'large', name: 'Bus stop', street: '5th Cross Road', pos: [6.9, 6.2],
    desc: 'Plastic wrappers, bags and loose litter spread along the roadside for several metres.', route: [DEPOT, [9.8, 2.9], [7.4, 2.9]] },
  { n: 2, card: 2, cat: 'open_dump', ai: 'open_dump', conf: 88, size: 'medium', name: 'Wall by the road', street: '2nd Main Road', pos: [-6.2, -1.25],
    desc: 'Mixed household waste dumped against a wall, right under a sign asking people not to throw garbage here.', route: [DEPOT, [9.8, 1.1], [-5.6, 1.1]] },
  { n: 3, card: 3, cat: 'construction_debris', ai: 'open_dump', conf: 64, size: 'medium', name: 'Building site', street: 'Ward Office Road', pos: [3.9, -4.6],
    desc: 'Broken building material and other debris dumped by the road next to a building site.', route: [DEPOT, [9.8, 1.1], [0.9, 1.1], [0.9, -4.2]] },
  { n: 4, card: null, mega: true, cat: 'open_dump', ai: 'open_dump', conf: 95, size: 'large', name: 'Mega dump by the park', street: 'Park Road', pos: [-7, 6.2],
    desc: 'A huge mound of mixed garbage, bags, sacks and old tyres, taller than a person and spreading across the corner of the park.', route: [DEPOT, [9.8, 2.9], [-6.4, 2.9]] },
  { n: 5, card: 1, cat: 'open_burning', ai: 'open_burning', conf: 93, size: 'small', name: 'Empty plot', street: '5th Cross Road', pos: [10.3, 8.6],
    desc: 'Waste is being burned in an empty plot, sending smoke over the road.', route: [DEPOT, [9.8, 2.9], [10.2, 6.4]] },
];
// A bonus spot: a neighbour already reported it and GBA has cleaned it. The visitor only confirms it with a cleanup photo.
export const EXTRA = { n: 6, card: null, extra: true, cat: 'open_dump', ai: 'open_dump', conf: 90, size: 'medium', name: 'Lane by the houses', street: '1st Cross Road', pos: [-2.6, -6.6],
  desc: 'Household garbage dumped at the corner of the lane, reported by a neighbour.', route: [] };
export const ALL = [...SPOTS, EXTRA];
