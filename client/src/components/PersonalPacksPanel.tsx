import { useState } from 'react';
import { Check, Download, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { Locale, WordPackSummary } from '@bashword/shared';
import { getT } from '../i18n';
import { PersonalWordPack } from '../lib/personalPacks';

interface PersonalPacksPanelProps {
  locale: Locale;
  packs: PersonalWordPack[];
  roomPacks: WordPackSummary[];
  youId: string;
  onCreateNew: () => void;
  onEdit: (pack: PersonalWordPack) => void;
  onExport: (pack: PersonalWordPack) => void;
  onDelete: (pack: PersonalWordPack) => void;
  onToggleInRoom: (pack: PersonalWordPack, loadedRoomPackId?: string) => void;
}

export function PersonalPacksPanel({
  locale,
  packs,
  roomPacks,
  youId,
  onCreateNew,
  onEdit,
  onExport,
  onDelete,
  onToggleInRoom,
}: PersonalPacksPanelProps) {
  const t = getT(locale);
  const [exportedId, setExportedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleExport = (pack: PersonalWordPack) => {
    onExport(pack);
    setExportedId(pack.id);
    setTimeout(() => setExportedId((prev) => (prev === pack.id ? null : prev)), 1800);
  };

  return (
    <div className="pt-3 border-t-2 border-ink/15 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-quizpurple" />
          <span className="text-sm font-black text-ink">
            {t.myPersonalPacks} ({packs.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="bw-btn-amber py-1.5 px-3 text-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.addCustomPack}
        </button>
      </div>

      {packs.length === 0 ? (
        <div className="p-3.5 rounded-2xl bg-[#F5F3FA] border-2 border-dashed border-ink/35 text-xs font-bold text-muted flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>{t.myPacksEmptyHint}</span>
          <button
            type="button"
            onClick={onCreateNew}
            className="text-quizpurple font-black hover:underline shrink-0"
          >
            ✨ {t.createWithAiBtn}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {packs.map((pack) => {
            const loadedInRoom = roomPacks.find(
              (rp) => rp.ownerId === youId && rp.personalPackId === pack.id
            );
            const isExported = exportedId === pack.id;
            const isConfirmingDelete = confirmDeleteId === pack.id;

            return (
              <div
                key={pack.id}
                className={`p-3 rounded-2xl border-2 transition-all space-y-2.5 ${
                  loadedInRoom
                    ? 'bg-mint/20 border-ink shadow-card-sm'
                    : 'bg-[#F5F3FA] border-ink/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-sm text-ink truncate">{pack.name}</div>
                    <div className="text-[11px] font-bold text-muted">
                      {pack.lang === 'ar' ? t.langAr : t.langEn} • {pack.words.length}{' '}
                      {t.wordsReadyCount}
                    </div>
                  </div>
                </div>

                {/* Owner actions: Edit / Export .txt / Delete */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onEdit(pack)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-ink/40 text-[11px] font-extrabold text-ink hover:bg-quizyellow transition-colors"
                  >
                    <Pencil className="w-3 h-3" />
                    {t.editPersonalPack}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport(pack)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-ink/40 text-[11px] font-extrabold text-ink hover:bg-mint/40 transition-colors"
                  >
                    {isExported ? (
                      <Check className="w-3 h-3 text-emerald-700" />
                    ) : (
                      <Download className="w-3 h-3" />
                    )}
                    {isExported ? t.exportedFeedback : t.exportPersonalPack}
                  </button>
                  {isConfirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(null);
                        onDelete(pack);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-bash border border-ink text-[11px] font-black text-white"
                    >
                      <Trash2 className="w-3 h-3" />
                      {t.confirmDeletePack}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(pack.id);
                        setTimeout(
                          () => setConfirmDeleteId((prev) => (prev === pack.id ? null : prev)),
                          3500
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-ink/40 text-[11px] font-extrabold text-bash hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      {t.deletePersonalPack}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onToggleInRoom(pack, loadedInRoom?.id)}
                  className={`w-full py-1.5 px-3 rounded-xl border-2 border-ink text-xs font-black inline-flex items-center justify-center gap-1.5 transition-all ${
                    loadedInRoom
                      ? 'bg-mint text-ink hover:brightness-95'
                      : 'bg-white text-ink hover:bg-quizyellow'
                  }`}
                >
                  {loadedInRoom ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {t.loadedInRoom}
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      {t.useInRoom}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
