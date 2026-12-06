export interface ScientificMetric {
  label: string;
  value: string;
}

export interface ArchivePrint {
  id: number;
  title: string;
  artist: string;
  discipline: string;
  year: string;
  category: "MESSAGE" | "DISCOVERY" | "STORY";
  imageUrl: string;
  description: string;
  methodology: string;
  metrics: ScientificMetric[];
  fullText: string[];
  baseline2026: string;
  reality2126: string;
}

export const GALLERY_COMPLEMENT_IMAGES: string[] = [
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528727/message-from-2126/gallery/images.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528722/message-from-2126/gallery/images-5.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528723/message-from-2126/gallery/images-6.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528724/message-from-2126/gallery/images-7.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528726/message-from-2126/gallery/images-8.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528729/message-from-2126/gallery/istockphoto-1587601513-612x612.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528731/message-from-2126/gallery/istockphoto-2094219697-612x612.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528733/message-from-2126/gallery/istockphoto-2229864128-612x612.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528734/message-from-2126/gallery/istockphoto-2234857452-612x612.jpg",
  "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528735/message-from-2126/gallery/istockphoto-2270883008-612x612.jpg",
];

export const ARCHIVE_PRINTS: ArchivePrint[] = [
  {
    id: 0,
    title: "To The People Of 2026",
    artist: "Archivist Office, New Geneva",
    discipline: "Radio Chronometry",
    year: "2126",
    category: "MESSAGE",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528736/message-from-2126/gallery/npj_space_exploration_homepage_hero-6cbd659e40588b0fdb5ba432839cd8dc.jpg",
    description:
      "Primary narrow-band transmission modulated onto the 21 cm neutral hydrogen transition across a one-century baseline.",
    methodology:
      "Phase-conjugated narrow-band injection verified against zero-parallax terrestrial baseline measurements.",
    metrics: [
      { label: "Carrier Frequency", value: "1420.405 MHz" },
      { label: "Parallax Drift", value: "0.000 arcsec" },
      { label: "Modulation", value: "64-QAM Phase Coherent" },
      { label: "Temporal Span", value: "2026 — 2126 (+100 yr)" },
    ],
    fullText: [
      "If this carrier resolves on your receivers, the narrow-band window held across a century of background noise.",
      "Do not look for our survival in a single breakthrough. Between 2031 and 2068, three deliberate engineering and civic shifts altered Earth's energy and water balance.",
    ],
    baseline2026: "Rising atmospheric forcing and energy-intensive silicon grids",
    reality2126: "Low-dissipation photonic infrastructure and stabilized watersheds",
  },
  {
    id: 1,
    title: "Photonic Neural Mesh",
    artist: "Helion Optical Group",
    discipline: "Integrated Photonics",
    year: "2041",
    category: "DISCOVERY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528717/message-from-2126/gallery/artworks-000597784127-dsytq8-t500x500.jpg",
    description:
      "Silicon-nitride and lithium-niobate optical waveguides executing dense matrix interference at room temperature with negligible thermal waste.",
    methodology:
      "Multi-plane diffractive waveguiding measured across 128 stacked optical strata using femtosecond pump-probe imaging.",
    metrics: [
      { label: "Relative Energy", value: "0.3% of 2026 load" },
      { label: "Operating Temperature", value: "294 K (Ambient)" },
      { label: "Optical Bandwidth", value: "42.6 THz" },
      { label: "Surface Heat Flux", value: "Under 0.4 W/cm²" },
    ],
    fullText: [
      "Your century worried machine intelligence would exhaust regional power and freshwater reserves just to compute.",
      "In 2041, coherent light-traps replaced copper interconnects entirely. Compute clusters stopped drawing evaporative cooling water from stressed river basins.",
    ],
    baseline2026: "Megawatt copper clusters constrained by thermal dissipation",
    reality2126: "Ambient optical lattices running at 0.3% legacy power draw",
  },
  {
    id: 2,
    title: "Magnetized Fusion Torus",
    artist: "Reykjavik Plasma Conservatory",
    discipline: "Magnetic Confinement",
    year: "2039",
    category: "DISCOVERY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528718/message-from-2126/gallery/futuristic-domed-city-under-a-protective-transparent-energy-shield-photo.jpg",
    description:
      "Quasi-isodynamic modular stellarator geometry sustaining continuous deuterium-helium ignition via high-temperature superconducting magnets.",
    methodology:
      "Magnetic flux-surface reconstruction across 480 boundary sensors with closed-loop eddy-current stabilization.",
    metrics: [
      { label: "Core Ion Temperature", value: "165 million K" },
      { label: "Energy Gain (Q)", value: "38.4 continuous" },
      { label: "Magnetic Field", value: "21.8 Tesla" },
      { label: "Desalination Byproduct", value: "Closed mineral recovery" },
    ],
    fullText: [
      "Net-positive fusion left research journals and became ordinary coastal utility infrastructure in 2039.",
      "Arid regions stabilized within two decades once deep seawater desalination no longer depended on combustion fuels.",
    ],
    baseline2026: "Short laboratory pulses lasting seconds at net thermal break-even",
    reality2126: "Continuous coastal stellarators supplying regional freshwater",
  },
  {
    id: 3,
    title: "Deep-Shelf Kelp Reversal",
    artist: "Pacific Thermocline Observatory",
    discipline: "Marine Biogeochemistry",
    year: "2074",
    category: "DISCOVERY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528719/message-from-2126/gallery/images-1.jpg",
    description:
      "Autonomous macroalgae uplift frames anchored in nutrient upwelling shelves, transferring mineralized carbon directly beneath the thermocline.",
    methodology:
      "Multi-spectral bathymetric sonar tracking seasonal biomass sinking across 40 continental shelf corridors.",
    metrics: [
      { label: "Carbon Sequestered", value: "11.4 Gt CO₂ / year" },
      { label: "Surface Ocean pH", value: "+0.18 pH recovery" },
      { label: "Canopy Depth", value: "45 — 180 meters" },
      { label: "Sinking Horizon", value: "Over 1,200 years" },
    ],
    fullText: [
      "Stratospheric sulfur spraying nearly destabilized Asian monsoon rainfall in 2049 before global treaties halted atmospheric injection.",
      "Ocean shelves carried the carbon burden instead, restoring coastal carbonate chemistry and dissolved oxygen within forty years.",
    ],
    baseline2026: "Accelerating ocean acidification and shallow coral die-offs",
    reality2126: "40 coastal kelp corridors restoring surface aragonite saturation",
  },
  {
    id: 4,
    title: "Atacama 03:17 UTC",
    artist: "High Plateau Night Watch",
    discipline: "Radio Interferometry",
    year: "2026",
    category: "STORY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528716/message-from-2126/gallery/michael-lopez-alegria-space-module-station-assembly-international-october-2000.webp",
    description:
      "Original spectral waterfall logged on October 14, 2026 when Dish 04 resolved a zero-parallax terrestrial carrier during deep-sky calibration.",
    methodology:
      "Matched-filter autocorrelation over 18.4 million frequency bins isolating a 0.38 Hz signal centered on neutral hydrogen.",
    metrics: [
      { label: "Signal Width", value: "0.38 Hz" },
      { label: "Sidereal Motion", value: "0.00 ms / hr" },
      { label: "Signal-to-Noise", value: "10,000 : 1" },
      { label: "First Capture", value: "Oct 14, 2026 · 03:17 UTC" },
    ],
    fullText: [
      "Dish 04 was running routine galactic hydrogen sweeps before dawn when a narrow synthetic line divided the noise floor.",
      "No orbital craft crossed the zenith beam. Parallax measured zero; the wave originated from Earth.",
    ],
    baseline2026: "Routine 21 cm astronomical calibration sweep",
    reality2126: "Established a continuous two-epoch archival link",
  },
  {
    id: 5,
    title: "Header Paradox +100",
    artist: "Chronometry Verification Desk",
    discipline: "Optical Atomic Timekeeping",
    year: "2026",
    category: "STORY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528715/message-from-2126/gallery/2ece58ce-5626-4c54-9514-8e1c33c847d8.avif",
    description:
      "Preamble frame audit showing an embedded optical lattice timestamp reading October 14, 2126 alongside live local weather telemetry.",
    methodology:
      "Bit-plane demodulation cross-referenced against bunker barometric pressure and seismic micro-tremors recorded seconds earlier.",
    metrics: [
      { label: "Receiver Timestamp", value: "2026.10.14 UTC" },
      { label: "Encoded Stamp", value: "2126.10.14 UTC" },
      { label: "Clock Stability", value: "1.4 × 10⁻¹⁸" },
      { label: "Local Weather Match", value: "Exact barometric parity" },
    ],
    fullText: [
      "Inside the preamble sat an optical lattice timestamp dated one hundred years ahead to the exact phase.",
      "To rule out instrumentation faults or orbital spoofing, the signal echoed wind-shear telemetry measured outside the bunker six seconds prior.",
    ],
    baseline2026: "Unidirectional local caesium-fountain synchronization",
    reality2126: "Verified forward-epoch signature across local atmospheric logs",
  },
  {
    id: 6,
    title: "The Quiet Megacities",
    artist: "Civic Infrastructure Commons",
    discipline: "Urban Climatology",
    year: "2088",
    category: "DISCOVERY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528720/message-from-2126/gallery/images-2.jpg",
    description:
      "Progressive unpaving of urban asphalt corridors paired with subterranean tube logistics and permeable flood-forest canopies.",
    methodology:
      "Continuous decibel contour mapping and urban canyon thermal imaging across 140 metropolitan belts.",
    metrics: [
      { label: "Acoustic Reduction", value: "-24.5 dBA" },
      { label: "Asphalt Reclaimed", value: "62.4% restored soil" },
      { label: "Peak Summer Cooling", value: "-6.4 °C ambient drop" },
      { label: "Freight Underground", value: "94% modal share" },
    ],
    fullText: [
      "Generations born after 2080 only encountered combustion highway noise inside archival recordings.",
      "High-albedo stone and shade canopies cooled summer neighborhoods while recharging depleted urban water tables.",
    ],
    baseline2026: "Heat-trapping asphalt sprawl and 78 dBA traffic corridors",
    reality2126: "Cool permeable streetscapes and quiet underground freight",
  },
  {
    id: 7,
    title: "Lunar Regolith Foundries",
    artist: "Mare Tranquillitatis Annex",
    discipline: "Off-World Metallurgy",
    year: "2095",
    category: "DISCOVERY",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528721/message-from-2126/gallery/images-3.jpg",
    description:
      "Solar-concentrator sintering presses casting orbital structural trusses from raw lunar basalt to spare Earth's upper atmosphere.",
    methodology:
      "Trace spectrometry of cislunar orbital array assemblies lifted via electromagnetic surface mass drivers.",
    metrics: [
      { label: "Earth Launch Offset", value: "92% built off-world" },
      { label: "Electromagnetic Track", value: "2.4 km mass driver" },
      { label: "Sintered Alloy Purity", value: "99.2% Ti / Fe" },
      { label: "Stratospheric Black Carbon", value: "Eliminated" },
    ],
    fullText: [
      "Heavy industrial launches departed Earth's biosphere quietly once solar sintering matured on the lunar surface.",
      "Protecting upper-stratospheric ozone mattered as much to long-term climate stability as cutting ground emissions.",
    ],
    baseline2026: "Chemical rocket plumes injecting soot into the upper stratosphere",
    reality2126: "92% of heavy orbital structures sintered from lunar soil",
  },
  {
    id: 8,
    title: "The Century Accord",
    artist: "Stewardship Council Archive",
    discipline: "Long-Horizon Governance",
    year: "2062",
    category: "MESSAGE",
    imageUrl: "https://res.cloudinary.com/lh5orvxy/image/upload/f_auto,q_auto/v1796528721/message-from-2126/gallery/images-4.jpg",
    description:
      "Statutory accounting standard requiring public infrastructure to maintain positive soil, aquifer, and carbon solvency over a 100-year horizon.",
    methodology:
      "Natural-capital balance sheets reviewed annually by randomized citizen assemblies alongside fiscal appropriations.",
    metrics: [
      { label: "Mandatory Audit Window", value: "100 Years" },
      { label: "Annual Topsoil Recovery", value: "+1.9% net gain" },
      { label: "Active Citizen Juries", value: "4,200 municipalities" },
      { label: "Future Discount Rate", value: "0.00%" },
    ],
    fullText: [
      "Every public infrastructure bill had to answer one legal question before enactment: does it leave 2126 solvent?",
      "Giving future inhabitants an equal zero-discount ledger weight was the decisive institutional reform of the century.",
    ],
    baseline2026: "Short electoral budgets discounting long-term ecological costs",
    reality2126: "Binding zero-discount century solvency audits on public works",
  },
];
