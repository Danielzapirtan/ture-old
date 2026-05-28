import React, { useState, useEffect, useMemo } from 'react';
import { 
  format, 
  addMonths, 
  subMonths, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  isSameMonth, 
  isSameDay, 
  addDays, 
  eachDayOfInterval,
  isToday,
  getYear,
  getMonth
} from 'date-fns';
import { ro } from 'date-fns/locale';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar as CalendarIcon, 
  Clock, 
  Info, 
  Settings, 
  Sun, 
  Moon, 
  Coffee, 
  Umbrella,
  Download,
  Share2,
  Trash2,
  Zap,
  Check,
  Copy
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { 
  getTura, 
  getShiftForDate, 
  getRomanianHolidays,
  optimizeLeaves,
  USERS
} from './utils';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  // Refs
  const calendarRef = React.useRef<HTMLDivElement>(null);

  // State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [leaveDays, setLeaveDays] = useState<string[]>(() => {
    const stored = localStorage.getItem('leaveDays');
    return stored ? JSON.parse(stored) : [];
  });
  const [holidays, setHolidays] = useState<string[]>([]);
  const [tura, setTura] = useState(2);
  const [userParam, setUserParam] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Initialize from URL and LocalStorage
  useEffect(() => {
    const initFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const u = params.get('user') || localStorage.getItem('user');
      const t = params.get('tura') || localStorage.getItem('tura');
      
      if (u) {
        setUserParam(u);
        localStorage.setItem('user', u);
      }
      if (t) {
        localStorage.setItem('tura', t);
      }

      setTura(getTura(u, t));
    };

    initFromUrl();

    // Listen for URL changes (popstate)
    window.addEventListener('popstate', initFromUrl);
    return () => window.removeEventListener('popstate', initFromUrl);
  }, []);

  // Fetch holidays when year changes
  useEffect(() => {
    getRomanianHolidays(getYear(currentDate)).then(setHolidays);
  }, [getYear(currentDate)]);

  const handleUserChange = (newUser: string) => {
    setUserParam(newUser);
    localStorage.setItem('user', newUser);
    localStorage.removeItem('tura'); // Clear explicit tura if user is selected
    
    const newTura = getTura(newUser, null);
    setTura(newTura);

    // Update URL without refresh
    const url = new URL(window.location.href);
    url.searchParams.set('user', newUser);
    url.searchParams.delete('tura');
    window.history.pushState({}, '', url);
  };

  // Persist leave days
  useEffect(() => {
    localStorage.setItem('leaveDays', JSON.stringify(leaveDays));
  }, [leaveDays]);

  // Calendar calculations
  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart, { weekStartsOn: 1 });
  const endDate = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const calendarDays = useMemo(() => {
    return eachDayOfInterval({ start: startDate, end: endDate });
  }, [startDate, endDate]);

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

  const toggleLeaveDay = (date: Date) => {
    const key = format(date, 'yyyy-MM-dd');
    setLeaveDays(prev => 
      prev.includes(key) ? prev.filter(d => d !== key) : [...prev, key]
    );
  };

  const handleOptimize = () => {
    const optimized = optimizeLeaves(getYear(currentDate), getMonth(currentDate), tura, holidays);
    if (optimized) {
      if (window.confirm('Vrei să aplici sugestia de optimizare a concediului pentru această lună?')) {
        setLeaveDays(prev => {
          const filtered = prev.filter(d => !d.startsWith(format(currentDate, 'yyyy-MM')));
          return [...filtered, ...optimized];
        });
      }
    } else {
      alert('Nu s-a găsit o variantă de optimizare pentru această lună.');
    }
  };

  const clearLeaves = () => {
    if (window.confirm('Sigur vrei să ștergi toate zilele de concediu?')) {
      setLeaveDays([]);
    }
  };

  const handleExportPDF = async () => {
    if (!calendarRef.current) return;
    
    try {
      const canvas = await html2canvas(calendarRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: [canvas.width, canvas.height]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
      pdf.save(`Calendar_Ture_${format(currentDate, 'MMMM_yyyy')}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('A apărut o eroare la generarea PDF-ului.');
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    const title = 'Calendarul meu de Ture';
    const text = `Vezi calendarul meu de ture pentru ${format(currentDate, 'MMMM yyyy', { locale: ro })}.`;

    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
      } catch (error) {
        console.error('Error sharing:', error);
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
        alert('Link-ul a fost copiat în clipboard!');
      } catch (err) {
        console.error('Failed to copy: ', err);
      }
    }
  };

  // Stats for current month
  const stats = useMemo(() => {
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    let workHours = 0;
    let leaveCount = 0;
    
    days.forEach(day => {
      const shift = getShiftForDate(day, tura, leaveDays);
      if (shift.type === 'zi' || shift.type === 'noapte') workHours += 12;
      if (shift.type === 'concediu') leaveCount++;
    });

    return { workHours, leaveCount };
  }, [monthStart, monthEnd, tura, leaveDays]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 py-3 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-emerald-200">
              <CalendarIcon size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">Ture</h1>
              <p className="text-xs text-slate-500 font-medium">Calendarul tău de lucru</p>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-full">
            <button 
              onClick={prevMonth}
              className="p-2 hover:bg-white hover:shadow-sm rounded-full transition-all text-slate-600"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="px-4 py-1 text-sm font-semibold text-slate-700 min-w-[140px] text-center capitalize">
              {format(currentDate, 'MMMM yyyy', { locale: ro })}
            </div>
            <button 
              onClick={nextMonth}
              className="p-2 hover:bg-white hover:shadow-sm rounded-full transition-all text-slate-600"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1">Utilizator</span>
              <select 
                value={userParam || ''} 
                onChange={(e) => handleUserChange(e.target.value)}
                className="text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3 py-1.5 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 cursor-pointer outline-none appearance-none"
              >
                <option value="" disabled>Alege...</option>
                {USERS.map(u => (
                  <option key={u} value={u}>{u.toUpperCase()}</option>
                ))}
              </select>
            </div>
            <button 
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              className="p-2 text-slate-400 hover:text-slate-600 transition-colors bg-slate-50 rounded-full border border-slate-100"
            >
              <Settings size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Stats & Legend */}
        <aside className="lg:col-span-1 space-y-6">
          <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">Statistici Lună</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-2xl font-bold text-slate-900">{stats.workHours}</p>
                <p className="text-[10px] font-bold text-slate-500 uppercase">Ore Lucrate</p>
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold text-rose-600">{stats.leaveCount}</p>
                <p className="text-[10px] font-bold text-slate-500 uppercase">Zile Concediu</p>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">Legendă</h3>
            <div className="space-y-3">
              <LegendItem color="bg-emerald-50 text-emerald-700 border-emerald-100" icon={<Sun size={14} />} label="Tură de Zi" />
              <LegendItem color="bg-indigo-50 text-indigo-700 border-indigo-100" icon={<Moon size={14} />} label="Tură de Noapte" />
              <LegendItem color="bg-amber-50 text-amber-700 border-amber-100" icon={<Coffee size={14} />} label="Zi Liberă" />
              <LegendItem color="bg-rose-50 text-rose-700 border-rose-100" icon={<Umbrella size={14} />} label="Concediu" />
              <LegendItem color="bg-slate-100 text-slate-400 border-slate-200" icon={<Info size={14} />} label="Sărbătoare" />
            </div>
          </section>

          <section className="bg-emerald-900 rounded-2xl p-5 shadow-lg text-white space-y-4">
            <div className="flex items-center gap-2">
              <Zap size={18} className="text-emerald-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider">Planificator</h3>
            </div>
            <p className="text-xs text-emerald-200 leading-relaxed">
              Optimizează-ți zilele de concediu pentru a obține perioade libere mai lungi.
            </p>
            <button 
              onClick={handleOptimize}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 transition-colors rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-emerald-950/20"
            >
              Optimizează
            </button>
          </section>

          <button 
            onClick={clearLeaves}
            className="w-full flex items-center justify-center gap-2 py-3 text-rose-600 hover:bg-rose-50 transition-colors rounded-xl text-xs font-bold uppercase tracking-widest border border-rose-100"
          >
            <Trash2 size={16} />
            Șterge Concediile
          </button>
        </aside>

        {/* Calendar */}
        <div className="lg:col-span-3 space-y-6">
          <div ref={calendarRef} className="bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-100">
              {['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'].map(day => (
                <div key={day} className="py-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-px bg-slate-100">
              {calendarDays.map((day, idx) => {
                const isCurrentMonth = isSameMonth(day, currentDate);
                const isTodayDay = isToday(day);
                const shift = getShiftForDate(day, tura, leaveDays);
                const isHoliday = holidays.includes(format(day, 'yyyy-MM-dd'));
                
                return (
                  <button
                    key={idx}
                    onClick={() => isCurrentMonth && toggleLeaveDay(day)}
                    className={cn(
                      "min-h-[100px] sm:min-h-[120px] p-2 sm:p-3 text-left transition-all relative group",
                      isCurrentMonth ? "bg-white" : "bg-slate-50/50 opacity-40 pointer-events-none",
                      isTodayDay && "ring-2 ring-inset ring-emerald-500 z-10"
                    )}
                  >
                    <div className="flex justify-between items-start">
                      <span className={cn(
                        "text-sm font-mono font-medium",
                        isTodayDay ? "text-emerald-600 font-bold" : "text-slate-400",
                        isHoliday && !isTodayDay && "text-rose-500"
                      )}>
                        {format(day, 'd')}
                      </span>
                      {isHoliday && (
                        <div className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                      )}
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={cn(
                          "mt-2 p-1.5 rounded-lg border text-[10px] font-bold uppercase tracking-tighter sm:tracking-normal flex items-center gap-1.5 transition-colors",
                          shift.color
                        )}
                      >
                        {shift.type === 'zi' && <Sun size={10} />}
                        {shift.type === 'noapte' && <Moon size={10} />}
                        {shift.type === 'liber' && <Coffee size={10} />}
                        {shift.type === 'concediu' && <Umbrella size={10} />}
                        <span className="truncate">{shift.label}</span>
                      </motion.div>
                    </AnimatePresence>

                    {isCurrentMonth && (
                      <div className="absolute inset-0 bg-emerald-500/0 group-hover:bg-emerald-500/5 transition-colors pointer-events-none" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-4 py-4">
            <button 
              onClick={handleExportPDF}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <Download size={14} />
              Exportă PDF
            </button>
            <button 
              onClick={handleShare}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <Share2 size={14} />
              Partajează
            </button>
          </div>
        </div>
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 px-4">
        <div className="max-w-7xl mx-auto text-center space-y-2">
          <p className="text-xs font-medium text-slate-400">
            © {new Date().getFullYear()} Ture App. Toate drepturile rezervate.
          </p>
          <div className="flex justify-center gap-4 text-[10px] font-bold uppercase tracking-widest text-slate-300">
            <a href="#" className="hover:text-slate-500 transition-colors">Confidențialitate</a>
            <a href="#" className="hover:text-slate-500 transition-colors">Termeni</a>
            <a href="#" className="hover:text-slate-500 transition-colors">Contact</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LegendItem({ color, icon, label }: { color: string, icon: React.ReactNode, label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className={cn("w-8 h-8 rounded-lg border flex items-center justify-center", color)}>
        {icon}
      </div>
      <span className="text-xs font-medium text-slate-600">{label}</span>
    </div>
  );
}

