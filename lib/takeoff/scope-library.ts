import type { ScopeQuantityBasis } from "./quantities";

/**
 * The standard scope library.
 *
 * This is FlipSide's master bid form turned into structured data: the same standard component
 * checklist and room-by-room scope the crew already walks, keyed to the renovation order of
 * operations and linked to the takeoff quantity that justifies each line.
 *
 * The library defines *what work is standard for this kind of room*. It never carries a price.
 * Pricing stays in the cost catalog and the quote, so a scope line and a rate never drift into
 * each other by accident.
 */

export type ScopeItem = {
  key: string;
  label: string;
  /** Canonical renovation phase from `lib/constants.ts`. */
  phase: string;
  unit: string;
  basis: ScopeQuantityBasis;
  notes?: string;
};

export type ScopeGroup = {
  key: string;
  label: string;
  description: string;
  items: ScopeItem[];
};

export type RoomType = {
  key: string;
  label: string;
  scopeGroup: string;
};

/** Unit vocabulary from the SOW workbook reference tab, kept as the shared takeoff unit list. */
export const TAKEOFF_UNITS = [
  "N/A",
  "Sq. Ft.",
  "LF",
  "each",
  "Window",
  "Door, Interior",
  "Door, Exterior",
  "Door, Garage",
  "Light, Flushmount",
  "Light, Recessed",
  "Light, Ceiling Fan, Indoor",
  "Light, Ceiling Fan, Outdoor",
  "Light, Vanity",
  "Light, Pendant",
  "Electric, Switches",
  "Electric, Outlet Single",
  "Electric, Outlet Double",
  "Electric, Outlet GFI",
  "Electric, Outlet USB",
  "Fixture, Plumbing",
  "Appliance",
  "Cabinet",
  "Countertop",
  "gal",
  "roll",
] as const;

/**
 * Counted items the field sheet tracks by number rather than by measurement. These seed the
 * count grid so nothing standard is forgotten, and they are the count keys scope items resolve to.
 */
export const STANDARD_COUNTS = [
  { key: "count.outlets", label: "Outlets", unit: "Electric, Outlet Single", category: "Electrical" },
  { key: "count.outlets.gfi", label: "GFCI outlets", unit: "Electric, Outlet GFI", category: "Electrical" },
  { key: "count.outlets.usb", label: "USB outlets", unit: "Electric, Outlet USB", category: "Electrical" },
  { key: "count.switches", label: "Switches", unit: "Electric, Switches", category: "Electrical" },
  { key: "count.lights.flushmount", label: "Flush mount lights", unit: "Light, Flushmount", category: "Electrical" },
  { key: "count.lights.recessed", label: "Recessed lights", unit: "Light, Recessed", category: "Electrical" },
  { key: "count.lights.vanity", label: "Vanity light bars", unit: "Light, Vanity", category: "Electrical" },
  { key: "count.lights.pendant", label: "Pendant lights", unit: "Light, Pendant", category: "Electrical" },
  { key: "count.fans.ceiling", label: "Ceiling fans", unit: "Light, Ceiling Fan, Indoor", category: "Electrical" },
  { key: "count.fans.vent", label: "Ventilation fans", unit: "Electric, Outlet Single", category: "HVAC" },
  { key: "count.windows", label: "Windows", unit: "Window", category: "Windows" },
  { key: "count.doors.interior", label: "Interior doors", unit: "Door, Interior", category: "Doors" },
  { key: "count.doors.exterior", label: "Exterior doors", unit: "Door, Exterior", category: "Doors" },
  { key: "count.doors.garage", label: "Garage doors", unit: "Door, Garage", category: "Doors" },
  { key: "count.doors.bypass", label: "Closet bypass doors", unit: "Door, Interior", category: "Doors" },
  { key: "count.doors.bifold", label: "Bifold doors", unit: "Door, Interior", category: "Doors" },
  { key: "count.fixtures.plumbing", label: "Plumbing fixtures", unit: "Fixture, Plumbing", category: "Plumbing" },
  { key: "count.appliances", label: "Appliances", unit: "Appliance", category: "Appliances" },
] as const;

export const ROOM_TYPES: RoomType[] = [
  { key: "WHOLE_HOUSE", label: "Whole house / standard components", scopeGroup: "wholeHouse" },
  { key: "EXTERIOR", label: "Exterior", scopeGroup: "exterior" },
  { key: "GARAGE", label: "Garage", scopeGroup: "garage" },
  { key: "KITCHEN", label: "Kitchen", scopeGroup: "kitchen" },
  { key: "BATHROOM", label: "Bathroom", scopeGroup: "bathroom" },
  { key: "BATHROOM_MASTER", label: "Bathroom, master", scopeGroup: "bathroom" },
  { key: "BEDROOM", label: "Bedroom", scopeGroup: "bedroom" },
  { key: "BEDROOM_MASTER", label: "Bedroom, master", scopeGroup: "bedroom" },
  { key: "LIVING_ROOM", label: "Living room", scopeGroup: "livingSpace" },
  { key: "DINING_ROOM", label: "Dining room", scopeGroup: "livingSpace" },
  { key: "FAMILY_ROOM", label: "Family room", scopeGroup: "livingSpace" },
  { key: "OFFICE", label: "Office", scopeGroup: "utility" },
  { key: "LAUNDRY", label: "Laundry room", scopeGroup: "utility" },
  { key: "HALL", label: "Hall", scopeGroup: "utility" },
  { key: "STORAGE", label: "Storage room", scopeGroup: "utility" },
  { key: "BASEMENT", label: "Basement", scopeGroup: "utility" },
  { key: "OTHER", label: "Other / custom", scopeGroup: "livingSpace" },
];

const SQFT = "Sq. Ft." as const;
const LF = "LF" as const;

function item(
  key: string,
  label: string,
  phase: string,
  unit: string,
  basis: ScopeQuantityBasis,
  notes?: string,
): ScopeItem {
  return { key, label, phase, unit, basis, ...(notes ? { notes } : {}) };
}

const manual = (unit: string): ScopeQuantityBasis => ({ kind: "MANUAL", unit });
const surface = (...keys: Array<"floor" | "ceiling" | "wall.net" | "wall.gross" | "perimeter" | "baseboard">) =>
  ({ kind: "SURFACE", keys, unit: keys.every((key) => key === "floor" || key === "wall.net" || key === "wall.gross" || key === "ceiling") ? SQFT : LF }) as ScopeQuantityBasis;
const count = (key: string): ScopeQuantityBasis => ({ kind: "COUNT", key });
const material = (key: string): ScopeQuantityBasis => ({ kind: "MATERIAL", key });

export const SCOPE_GROUPS: Record<string, ScopeGroup> = {
  wholeHouse: {
    key: "wholeHouse",
    label: "Whole house / standard components",
    description:
      "The standard components FlipSide evaluates on every property before pricing room-level scope.",
    items: [
      item("wh.electrical.evaluate", "Evaluate electrical supply, load distribution and polarity", "Rough Electric", "N/A", manual("N/A")),
      item("wh.pest", "Pest control throughout", "Exterior", "N/A", manual("N/A")),
      item("wh.mold", "Mold remediation", "Drywall / Wall Covering", "N/A", manual("N/A")),
      item("wh.hvac.replace", "Replace HVAC", "Rough HVAC", "N/A", manual("N/A")),
      item("wh.panel.replace", "Replace electrical panel", "Rough Electric", "N/A", manual("N/A")),
      item("wh.devices.replace", "Replace outlets, switches and covers", "Trim / Doors / Hardware", "each", count("count.outlets")),
      item("wh.drywall.patch", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("wh.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("wh.paint.interior", "Prime and paint interior throughout", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("wh.paint.gallons", "Interior paint package", "Interior Paint", "gal", material("paint.wall")),
      item("wh.primer.gallons", "Primer package", "Interior Paint", "gal", material("primer")),
      item("wh.flooring.tile", "Install new tile floors throughout", "Flooring", SQFT, surface("floor")),
      item("wh.flooring.wood", "Install new wood or luxury vinyl floors throughout", "Flooring", SQFT, surface("floor")),
      item("wh.flooring.carpet", "Install carpet and padding in bedrooms", "Flooring", SQFT, surface("floor")),
      item("wh.lights.fixtures", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
      item("wh.fans.ceiling", "Install new ceiling fans", "Fixtures / Finish Trades", "each", count("count.fans.ceiling")),
      item("wh.baseboards", "Install new baseboards throughout", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("wh.insulation", "Insulation package", "Insulation", SQFT, material("insulation.batt")),
      item("wh.drywall.sheets", "Drywall material package", "Drywall / Wall Covering", "each", material("drywall.sheets")),
      item("wh.framing.studs", "Framing material package: studs", "Rough Framing", "each", material("framing.studs")),
      item("wh.materials.by.client", "Materials supplied by client", "Site Prep", "N/A", manual("N/A")),
    ],
  },
  exterior: {
    key: "exterior",
    label: "Exterior",
    description: "Envelope, access, drainage and exterior finish work.",
    items: [
      item("ext.foundation", "Repair foundation", "Exterior", "N/A", manual("N/A")),
      item("ext.roof", "Replace or repair roof", "Exterior", "Sq. Ft.", manual("Sq. Ft.")),
      item("ext.soffit", "Repair soffit and fascia where needed", "Exterior", "LF", surface("perimeter")),
      item("ext.woodRot", "Repair exterior wood rot where needed", "Exterior", "N/A", manual("N/A")),
      item("ext.pressureWash", "Pressure wash exterior", "Exterior", "Sq. Ft.", surface("wall.gross")),
      item("ext.paint", "Prep and paint exterior", "Exterior", "Sq. Ft.", surface("wall.gross")),
      item("ext.windows", "Install new windows throughout", "Exterior", "each", count("count.windows")),
      item("ext.screens", "Repair or replace window screens", "Exterior", "each", count("count.windows")),
      item("ext.doorBack", "Install new back door", "Exterior", "each", count("count.doors.exterior")),
      item("ext.doorFront", "Install new front door", "Exterior", "each", count("count.doors.exterior")),
      item("ext.doorSliding", "Install new sliding door", "Exterior", "each", count("count.doors.exterior")),
      item("ext.lights", "Install new exterior light fixtures", "Exterior", "each", manual("Light, Flushmount")),
    ],
  },
  garage: {
    key: "garage",
    label: "Garage",
    description: "Garage envelope, devices and doors.",
    items: [
      item("gar.windows", "Install new windows", "Exterior", "each", count("count.windows")),
      item("gar.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("gar.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("gar.paint", "Paint ceiling, walls and trim", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("gar.accessDoor", "Install new access door", "Trim / Doors / Hardware", "each", count("count.doors.interior")),
      item("gar.garageDoor", "Install new garage door", "Exterior", "each", count("count.doors.garage")),
      item("gar.lights", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
    ],
  },
  kitchen: {
    key: "kitchen",
    label: "Kitchen",
    description: "Kitchen scope from rough work through cabinets, counters and appliances.",
    items: [
      item("kit.windows", "Install new windows", "Exterior", "each", count("count.windows")),
      item("kit.roughPlumbing", "Rough in drain and vent lines", "Rough Plumbing", "N/A", manual("N/A")),
      item("kit.drainTrap", "Install new drain and trap", "Rough Plumbing", "each", count("count.fixtures.plumbing")),
      item("kit.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("kit.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("kit.paintCeiling", "Paint ceiling", "Interior Paint", SQFT, surface("ceiling")),
      item("kit.paintTrim", "Paint trim", "Interior Paint", LF, surface("baseboard")),
      item("kit.paintWalls", "Paint walls", "Interior Paint", SQFT, surface("wall.net")),
      item("kit.tileFloor", "Install and grout new tile floor", "Tile", SQFT, surface("floor")),
      item("kit.woodFloor", "Install new wood or LVP floor with underlayment", "Flooring", SQFT, surface("floor")),
      item("kit.baseboards", "Install new baseboards", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("kit.cabinets", "Install cabinets", "Cabinets", "LF", manual("LF")),
      item("kit.countertop", "Order and install countertop", "Counters", "Sq. Ft.", manual("Sq. Ft.")),
      item("kit.appliances", "New appliances (range, fridge, microwave, dishwasher)", "Fixtures / Finish Trades", "each", count("count.appliances")),
      item("kit.backsplash", "Install counter backsplash", "Tile", "Sq. Ft.", manual("Sq. Ft.")),
      item("kit.gfi", "Install GFCI outlets to code", "Rough Electric", "each", count("count.outlets.gfi")),
      item("kit.disposal", "Install new garbage disposal", "Fixtures / Finish Trades", "each", manual("each")),
      item("kit.lights", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
      item("kit.pendant", "Install pendant lights over the island", "Fixtures / Finish Trades", "each", count("count.lights.pendant")),
      item("kit.fan", "Install new ceiling fan", "Fixtures / Finish Trades", "each", count("count.fans.ceiling")),
    ],
  },
  bathroom: {
    key: "bathroom",
    label: "Bathroom",
    description: "Full bathroom scope including wet-area waterproofing and finish trades.",
    items: [
      item("bath.windows", "Install new windows", "Exterior", "each", count("count.windows")),
      item("bath.roughPlumbing", "Rough in drain and vent lines", "Rough Plumbing", "N/A", manual("N/A")),
      item("bath.drainTrap", "Install new drain and trap", "Rough Plumbing", "each", count("count.fixtures.plumbing")),
      item("bath.showerValve", "Install new shower valve", "Rough Plumbing", "each", count("count.fixtures.plumbing")),
      item("bath.showerPan", "Install or inspect shower pan", "Waterproofing / Tile Prep", "each", manual("each")),
      item("bath.waterproofing", "Waterproof wet area substrates", "Waterproofing / Tile Prep", SQFT, surface("floor", "wall.net")),
      item("bath.showerSurround", "Install new shower surround", "Tile", SQFT, surface("wall.net")),
      item("bath.tub", "Install new tub", "Fixtures / Finish Trades", "each", manual("each")),
      item("bath.vent", "Install new ventilation fan", "Rough HVAC", "each", count("count.fans.vent")),
      item("bath.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("bath.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("bath.paint", "Paint ceiling, walls and trim", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("bath.tileFloor", "Install and grout new tile floor", "Tile", SQFT, surface("floor")),
      item("bath.baseboards", "Install new baseboards", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("bath.toilet", "Set and install new toilet", "Fixtures / Finish Trades", "each", manual("each")),
      item("bath.gfi", "Install GFCI outlets to code", "Rough Electric", "each", count("count.outlets.gfi")),
      item("bath.lights", "Install light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.vanity")),
      item("bath.vanity", "Install vanity and sink", "Cabinets", "each", manual("each")),
      item("bath.accessories", "Install wall accessories", "Trim / Doors / Hardware", "each", manual("each")),
      item("bath.mirror", "Install wall mirror or medicine cabinet", "Trim / Doors / Hardware", "each", manual("each")),
      item("bath.door", "Install new panel door", "Trim / Doors / Hardware", "each", count("count.doors.interior")),
      item("bath.closetDoor", "Install new closet door", "Trim / Doors / Hardware", "each", count("count.doors.bypass")),
    ],
  },
  bedroom: {
    key: "bedroom",
    label: "Bedroom",
    description: "Bedroom scope from drywall and paint through flooring, doors and finish electrical.",
    items: [
      item("bed.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("bed.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("bed.paint", "Paint ceiling, walls and trim", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("bed.windows", "Install new windows", "Exterior", "each", count("count.windows")),
      item("bed.tileFloor", "Install and grout new tile floor", "Tile", SQFT, surface("floor")),
      item("bed.woodFloor", "Install new wood or LVP floor with underlayment", "Flooring", SQFT, surface("floor")),
      item("bed.carpet", "Install new carpet and padding", "Flooring", SQFT, surface("floor")),
      item("bed.baseboards", "Install new baseboards", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("bed.door", "Install new panel door", "Trim / Doors / Hardware", "each", count("count.doors.interior")),
      item("bed.closetDoor", "Install new closet door", "Trim / Doors / Hardware", "each", count("count.doors.bypass")),
      item("bed.lights", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
      item("bed.fan", "Install new ceiling fan", "Fixtures / Finish Trades", "each", count("count.fans.ceiling")),
    ],
  },
  livingSpace: {
    key: "livingSpace",
    label: "Living, dining and family space",
    description: "Open living areas: drywall, paint, flooring, baseboard and finish electrical.",
    items: [
      item("liv.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("liv.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("liv.paint", "Paint ceiling, walls and trim", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("liv.windows", "Install new windows", "Exterior", "each", count("count.windows")),
      item("liv.tileFloor", "Install and grout new tile floor", "Tile", SQFT, surface("floor")),
      item("liv.woodFloor", "Install new wood or LVP floor with underlayment", "Flooring", SQFT, surface("floor")),
      item("liv.carpet", "Install new carpet and padding", "Flooring", SQFT, surface("floor")),
      item("liv.baseboards", "Install new baseboards", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("liv.lights", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
      item("liv.fan", "Install new ceiling fan", "Fixtures / Finish Trades", "each", count("count.fans.ceiling")),
      item("liv.outlets", "Install or replace outlets and switches", "Rough Electric", "each", count("count.outlets")),
    ],
  },
  utility: {
    key: "utility",
    label: "Office, laundry, hall and storage",
    description: "Support space: drywall, paint, flooring, doors and devices.",
    items: [
      item("util.drywall", "Patch and repair drywall as needed", "Drywall / Wall Covering", SQFT, surface("wall.net")),
      item("util.texture", "Apply light knockdown to walls and ceiling", "Drywall / Wall Covering", SQFT, surface("wall.net", "ceiling")),
      item("util.paint", "Paint ceiling, walls and trim", "Interior Paint", SQFT, surface("wall.net", "ceiling")),
      item("util.flooring", "Install new flooring with underlayment", "Flooring", SQFT, surface("floor")),
      item("util.baseboards", "Install new baseboards", "Trim / Doors / Hardware", LF, surface("baseboard")),
      item("util.devices", "Install or replace outlets and switches", "Rough Electric", "each", count("count.outlets")),
      item("util.lights", "Install new light fixtures", "Fixtures / Finish Trades", "each", count("count.lights.flushmount")),
      item("util.door", "Install new interior door", "Trim / Doors / Hardware", "each", count("count.doors.interior")),
    ],
  },
};

export const SCOPE_GROUP_KEYS = Object.keys(SCOPE_GROUPS);

export function roomTypeLabel(roomType: string): string {
  return ROOM_TYPES.find((type) => type.key === roomType)?.label ?? "Other / custom";
}

export function scopeGroupForRoomType(roomType: string): ScopeGroup {
  const group = ROOM_TYPES.find((type) => type.key === roomType)?.scopeGroup ?? "livingSpace";
  return SCOPE_GROUPS[group] ?? SCOPE_GROUPS.livingSpace;
}

export function scopeItemsForRoomType(roomType: string): ScopeItem[] {
  return scopeGroupForRoomType(roomType).items;
}

export function scopeItemByKey(key: string): ScopeItem | null {
  for (const group of Object.values(SCOPE_GROUPS)) {
    const match = group.items.find((entry) => entry.key === key);
    if (match) return match;
  }
  return null;
}

export function standardCountByKey(key: string) {
  return STANDARD_COUNTS.find((entry) => entry.key === key) ?? null;
}
