// pattern: 0 solid, 1 stripes, 2 polka, 3 checker, 4 ombre
export const LOOKS = [
  { name: 'Royal', color: '#1D4ED8', second: '#0B1538', trim: '#FFB627', pattern: 0, shine: 0.45 },
  { name: 'Sunset', color: '#FF2FA0', second: '#FF7A1A', trim: '#FFD166', pattern: 4, shine: 0.35 },
  { name: 'Cherry', color: '#D7263D', second: '#FFF5F5', trim: '#FFF5F5', pattern: 2, shine: 0.25 },
  { name: 'Racing', color: '#141414', second: '#EEEEEE', trim: '#E10600', pattern: 3, shine: 0.2 },
];

// left / right are rim lights, ambient multiplies the whole body. Match them to
// the picture and the cut-out stops looking like a cut-out.
export const SCENES = [
  { name: 'Grid', left: [0.3, 0.1, 0.44], right: [0.42, 0.16, 0.3], ambient: [0.95, 0.9, 1.0] },
  { name: 'Beach', image: 'assets/bg/beach.jpg', left: [0.55, 0.32, 0.3], right: [0.3, 0.14, 0.16], ambient: [1, 0.93, 0.93] },
  { name: 'Neon', image: 'assets/bg/neon.jpg', left: [0.1, 0.2, 0.4], right: [0.5, 0.16, 0.42], ambient: [0.88, 0.86, 0.96] },
];

// Where the springs sit on the photo, in 0..1 of the original 1672 x 941 frame.
export const RIG = {
  image: 'assets/body.jpg',
  mask: 'assets/mask.png',
  width: 1672,
  height: 941,
  centres: [[0.37, 0.64], [0.63, 0.64]],
  radius: 0.135,
  charm: [0.4985, 0.568],
};
