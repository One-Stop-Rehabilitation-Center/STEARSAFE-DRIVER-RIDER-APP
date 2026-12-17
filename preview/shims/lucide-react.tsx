// Preview stand-in for lucide-react: a simple outline glyph per icon (the real app uses lucide icons).
import React from 'react';
type P = React.SVGProps<SVGSVGElement> & { size?: number };
const PATHS: Record<string, string> = {
  WifiOff: "<path d='M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M19 13a10 10 0 0 0-2.3-1.6M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 11 5'/><path d='M12 20h.01'/>",
  UserCircle2: "<circle cx='12' cy='12' r='9'/><circle cx='12' cy='10' r='3'/><path d='M6.5 18a6 6 0 0 1 11 0'/>",
  Star: "<path d='M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z'/>",
  Smartphone: "<rect x='7' y='2' width='10' height='20' rx='2'/><path d='M11 18h2'/>",
  Receipt: "<path d='M6 3h12v18l-3-2-3 2-3-2-3 2z'/><path d='M9 8h6M9 12h6'/>",
  MessageCircle: "<path d='M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z'/>",
  Download: "<path d='M12 3v12M7 10l5 5 5-5M4 20h16'/>",
  Camera: "<path d='M4 8h3l2-3h6l2 3h3v11H4z'/><circle cx='12' cy='13' r='3.5'/>","Tv": "<rect x='3' y='7' width='18' height='13' rx='2'/><path d='M8 3l4 4 4-4'/>", "Radio": "<rect x='3' y='8' width='18' height='12' rx='2'/><circle cx='16' cy='14' r='2.5'/><path d='M7 12h4M7 16h4M6 8l11-5'/>", "Play": "<path d='M7 4l13 8-13 8z'/>", "Square": "<rect x='6' y='6' width='12' height='12' rx='1'/>", "Volume2": "<path d='M4 9h4l5-4v14l-5-4H4z'/><path d='M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11'/>", "ShieldCheck": "<path d='M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z'/><path d='M9 12l2 2 4-4'/>", "ShieldAlert": "<path d='M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z'/><path d='M12 8v4M12 16h.01'/>", "X": "<path d='M6 6l12 12M18 6L6 18'/>", "Plus": "<path d='M12 5v14M5 12h14'/>", "ArrowLeft": "<path d='M19 12H5M11 6l-6 6 6 6'/>", "Loader2": "<path d='M12 3a9 9 0 1 0 9 9'/>", "Settings": "<circle cx='12' cy='12' r='3'/><path d='M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2'/>", "Mic": "<rect x='9' y='3' width='6' height='11' rx='3'/><path d='M5 11a7 7 0 0 0 14 0M12 18v3'/>", "MicOff": "<rect x='9' y='3' width='6' height='11' rx='3'/><path d='M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18'/>", "Languages": "<path d='M4 5h9M8.5 3v2M6 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8'/><path d='M13 21l4-9 4 9M14.5 18h5'/>", "QrCode": "<rect x='3' y='3' width='7' height='7'/><rect x='14' y='3' width='7' height='7'/><rect x='3' y='14' width='7' height='7'/><path d='M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3'/>", "Baby": "<path d='M9 12h.01M15 12h.01M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5'/><path d='M19 6.3a9 9 0 0 1 1.8 3.9 2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1'/>", "Building2": "<path d='M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z'/><path d='M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4'/>", "Users": "<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M22 21v-2a4 4 0 0 0-3-3.87'/><path d='M16 3.13a4 4 0 0 1 0 7.75'/>", "Eye": "<path d='M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z'/><circle cx='12' cy='12' r='3'/>", "Lock": "<rect x='5' y='11' width='14' height='10' rx='2'/><path d='M8 11V7a4 4 0 0 1 8 0v4'/>", "LockOpen": "<rect x='5' y='11' width='14' height='10' rx='2'/><path d='M8 11V7a4 4 0 0 1 7.5-2'/>", "Car": "<path d='M5 16h14M6 16l1.5-5h9L18 16M7 16v3M17 16v3'/><circle cx='8' cy='16' r='1'/><circle cx='16' cy='16' r='1'/>", "Plane": "<path d='M2 13l20-6-6 15-3-7z'/>", "Phone": "<path d='M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'/>", "MapPin": "<path d='M12 21s-7-6-7-12a7 7 0 0 1 14 0c0 6-7 12-7 12z'/><circle cx='12' cy='9' r='2.5'/>", "Clock": "<circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 3'/>", "CalendarClock": "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M3 10h18M8 3v4M16 3v4'/>", "CalendarPlus": "<rect x='3' y='5' width='18' height='16' rx='2'/><path d='M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5'/>", "CheckCircle2": "<circle cx='12' cy='12' r='9'/><path d='M8 12l3 3 5-6'/>", "AlertTriangle": "<path d='M12 3l10 18H2z'/><path d='M12 10v4M12 18h.01'/>", "User": "<circle cx='12' cy='8' r='4'/><path d='M4 21a8 8 0 0 1 16 0'/>", "UserCheck": "<circle cx='10' cy='8' r='4'/><path d='M3 21a7 7 0 0 1 14 0M16 11l2 2 4-4'/>", "UserPlus": "<circle cx='10' cy='8' r='4'/><path d='M3 21a7 7 0 0 1 14 0M19 8v6M16 11h6'/>", "Power": "<path d='M12 3v9'/><path d='M6.3 7a8 8 0 1 0 11.4 0'/>", "Send": "<path d='M22 2L11 13M22 2l-7 20-4-9-9-4z'/>", "Trash2": "<path d='M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14'/>", "FileDown": "<path d='M14 3H6v18h12V7z'/><path d='M12 11v6M9 14l3 3 3-3'/>", "Navigation": "<path d='M3 11l18-8-8 18-2-8z'/>", "LocateFixed": "<circle cx='12' cy='12' r='7'/><circle cx='12' cy='12' r='2'/><path d='M12 2v3M12 19v3M2 12h3M19 12h3'/>", "ExternalLink": "<path d='M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'/>", "Share2": "<circle cx='18' cy='5' r='2.5'/><circle cx='6' cy='12' r='2.5'/><circle cx='18' cy='19' r='2.5'/><path d='M8 11l8-5M8 13l8 5'/>", "MessageSquare": "<path d='M4 4h16v12H8l-4 4z'/>", "ClipboardCheck": "<rect x='5' y='4' width='14' height='17' rx='2'/><path d='M9 4h6v3H9zM9 14l2 2 4-4'/>", "ScanFace": "<path d='M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4'/><circle cx='12' cy='11' r='3'/><path d='M8 17a5 5 0 0 1 8 0'/>", "MonitorUp": "<rect x='3' y='4' width='18' height='12' rx='2'/><path d='M12 13V8M9.5 10.5L12 8l2.5 2.5M8 20h8'/>", "BellRing": "<path d='M6 9a6 6 0 0 1 12 0c0 6 3 8 3 8H3s3-2 3-8'/><path d='M10.3 21a2 2 0 0 0 3.4 0M3 5l2 1M21 5l-2 1'/>", "Copy": "<rect x='9' y='9' width='12' height='12' rx='2'/><path d='M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'/>", "Check": "<path d='M5 12l5 5 9-10'/>", "EyeOff": "<path d='M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1'/>", "Hand": "<path d='M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7 6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.6-1.5L8 15'/>", "KeyRound": "<circle cx='8' cy='15' r='4'/><path d='M11 12l9-9M17 6l3 3M15 8l2 2'/>", "UserX": "<circle cx='10' cy='8' r='4'/><path d='M3 21a7 7 0 0 1 14 0M17 8l4 4M21 8l-4 4'/>", "BadgeCheck": "<path d='M12 2l2.4 2.1 3.2-.3.8 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.8 3.1-3.2-.3L12 22l-2.4-2.1-3.2.3-.8-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.8-3.1 3.2.3z'/><path d='M8.5 12l2.5 2.5 4.5-5'/>", "Truck": "<path d='M2 6h11v10H2zM13 10h4l4 4v2h-8'/><circle cx='6' cy='17.5' r='1.8'/><circle cx='17' cy='17.5' r='1.8'/>", "Printer": "<path d='M6 9V3h12v6M6 18H4v-7h16v7h-2'/><rect x='6' y='14' width='12' height='7'/>", "Droplets": "<path d='M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'/>", "Footprints": "<path d='M7 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM17 9c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM5 16h4M15 22h4'/>", "HeartPulse": "<path d='M20 8.5c0 5-8 11-8 11s-8-6-8-11A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 8 2.5z'/><path d='M3 12h4l2-3 3 6 2-3h7'/>", "Salad": "<path d='M3 12h18a9 9 0 0 1-18 0zM7 12a5 5 0 0 1 10 0M12 7V3'/>", "PawPrint": "<circle cx='11' cy='4' r='2'/><circle cx='18' cy='8' r='2'/><circle cx='4' cy='8' r='2'/><path d='M8 14c0-2 2-4 4-4s4 2 4 4-1 6-4 6-4-4-4-6z'/>", "Timer": "<circle cx='12' cy='13' r='8'/><path d='M12 9v4l2 2M9 2h6'/>"};
const mk = (name: string) => { const C = ({ size = 24, className, ...rest }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" {...rest}
    dangerouslySetInnerHTML={{ __html: PATHS[name] ?? "<circle cx='12' cy='12' r='8'/>" }} />); C.displayName = name; return C; };

export const AlertTriangle = mk('AlertTriangle');
export const ArrowLeft = mk('ArrowLeft');
export const CalendarClock = mk('CalendarClock');
export const CalendarPlus = mk('CalendarPlus');
export const Car = mk('Car');
export const CheckCircle2 = mk('CheckCircle2');
export const ClipboardCheck = mk('ClipboardCheck');
export const Clock = mk('Clock');
export const ExternalLink = mk('ExternalLink');
export const FileDown = mk('FileDown');
export const Loader2 = mk('Loader2');
export const LocateFixed = mk('LocateFixed');
export const Lock = mk('Lock');
export const LockOpen = mk('LockOpen');
export const MapPin = mk('MapPin');
export const MessageSquare = mk('MessageSquare');
export const Mic = mk('Mic');
export const MicOff = mk('MicOff');
export const Languages = mk('Languages');
export const Eye = mk('Eye');
export const Users = mk('Users');
export const Building2 = mk('Building2');
export const Baby = mk('Baby');
export const QrCode = mk('QrCode');
export const MonitorUp = mk('MonitorUp');
export const Navigation = mk('Navigation');
export const Phone = mk('Phone');
export const Plane = mk('Plane');
export const Plus = mk('Plus');
export const Power = mk('Power');
export const ScanFace = mk('ScanFace');
export const Send = mk('Send');
export const Settings = mk('Settings');
export const Share2 = mk('Share2');
export const ShieldAlert = mk('ShieldAlert');
export const ShieldCheck = mk('ShieldCheck');
export const Trash2 = mk('Trash2');
export const User = mk('User');
export const UserCheck = mk('UserCheck');
export const UserPlus = mk('UserPlus');
export const BellRing = mk('BellRing');
export const Copy = mk('Copy');
export const Check = mk('Check');
export const Timer = mk('Timer');
export const Salad = mk('Salad');
export const HeartPulse = mk('HeartPulse');
export const Footprints = mk('Footprints');
export const Droplets = mk('Droplets');
export const Printer = mk('Printer');
export const Truck = mk('Truck');
export const BadgeCheck = mk('BadgeCheck');
export const UserX = mk('UserX');
export const KeyRound = mk('KeyRound');
export const Hand = mk('Hand');
export const EyeOff = mk('EyeOff');
export const X = mk('X');
export const Tv = mk('Tv');
export const Radio = mk('Radio');
export const Play = mk('Play');
export const Square = mk('Square');
export const Volume2 = mk('Volume2');
export const Camera = mk('Camera');
export const Download = mk('Download');
export const MessageCircle = mk('MessageCircle');
export const Receipt = mk('Receipt');
export const Smartphone = mk('Smartphone');
export const Star = mk('Star');
export const UserCircle2 = mk('UserCircle2');
export const WifiOff = mk('WifiOff');
export const PawPrint = mk('PawPrint');
export const CloudRain = mk('CloudRain');
export const Heart = mk('Heart');
