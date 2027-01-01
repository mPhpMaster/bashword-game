import { Check, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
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
  onDelete,
  onToggleInRoom,
}: PersonalPacksPanelProps) {
  const t = getT(locale);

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

            return (
              <div
                key={pack.id}
                className={`p-3 rounded-2xl border-2 transition-all space-y-2 ${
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
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEdit(pack)}
                      title={t.editPersonalPack}
                      className="p-1.5 rounded-lg bg-white border border-ink/30 text-ink hover:bg-quizyellow transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(pack)}
                      title={t.deletePersonalPack}
                      className="p-1.5 rounded-lg bg-white border border-ink/30 text-bash hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
