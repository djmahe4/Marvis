import React, {
  useState,
  useRef,
  useImperativeHandle,
  forwardRef,
  useEffect,
} from 'react';
import { Folder, FileText, Hash } from 'lucide-react';
import { useWikiMentions } from '../features/wiki/hooks';
import type { MentionItem } from '../features/wiki/hooks';

export interface MentionInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  containerClassName?: string;
}

export const MentionInput = forwardRef<HTMLInputElement, MentionInputProps>(
  (
    {
      className = '',
      containerClassName = '',
      value = '',
      onChange,
      onKeyDown,
      onSelect,
      onKeyUp,
      onClick,
      onBlur,
      ...props
    },
    ref
  ) => {
    const stringValue = String(value ?? '');
    const [cursorPos, setCursorPos] = useState<number | null>(null);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [isOpen, setIsOpen] = useState(true);

    const inputRef = useRef<HTMLInputElement | null>(null);
    useImperativeHandle(ref, () => inputRef.current!);

    const updateCursor = (e: React.SyntheticEvent<HTMLInputElement>) => {
      setCursorPos(e.currentTarget.selectionStart);
      setIsOpen(true);
    };

    const currentCursor = cursorPos !== null ? cursorPos : stringValue.length;
    const textBeforeCursor = stringValue.slice(0, currentCursor);
    const lastAtIndex = textBeforeCursor.lastIndexOf('@');

    let activeQuery = '';
    if (lastAtIndex !== -1) {
      const charBefore = lastAtIndex > 0 ? textBeforeCursor[lastAtIndex - 1] : ' ';
      const candidate = textBeforeCursor.slice(lastAtIndex, currentCursor);
      if (/\s/.test(charBefore) && !/\s/.test(candidate)) {
        activeQuery = candidate;
      }
    }

    const showDropdown = isOpen && Boolean(activeQuery);
    const { data: suggestions = [], isLoading } = useWikiMentions(activeQuery);

    // Keep selectedIndex within range when suggestions update
    useEffect(() => {
      if (selectedIndex >= suggestions.length && suggestions.length > 0) {
        setSelectedIndex(0);
      }
    }, [suggestions, selectedIndex]);

    const handleSelect = (item: MentionItem) => {
      if (lastAtIndex === -1) return;
      const textBeforeAt = stringValue.slice(0, lastAtIndex);
      const textAfterCursor = stringValue.slice(currentCursor);
      const insertText = item.label + ' ';
      const newVal = textBeforeAt + insertText + textAfterCursor;
      const newCursorPos = textBeforeAt.length + insertText.length;

      if (inputRef.current) {
        const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )?.set;
        if (nativeInputValueSetter) {
          nativeInputValueSetter.call(inputRef.current, newVal);
          const event = new Event('input', { bubbles: true });
          inputRef.current.dispatchEvent(event);
        }

        onChange?.({
          target: { value: newVal },
          currentTarget: { value: newVal },
        } as React.ChangeEvent<HTMLInputElement>);

        setTimeout(() => {
          if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.setSelectionRange(newCursorPos, newCursorPos);
            setCursorPos(newCursorPos);
          }
        }, 0);
      }
      setIsOpen(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (showDropdown && suggestions.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex((prev) => (prev + 1) % suggestions.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex(
            (prev) => (prev - 1 + suggestions.length) % suggestions.length
          );
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          if (suggestions[selectedIndex]) {
            handleSelect(suggestions[selectedIndex]);
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsOpen(false);
          return;
        }
      }

      onKeyDown?.(e);
    };

    const isFlex1 = className.includes('flex-1');
    const widthMatch = className.match(/\bw-\S+/)?.[0];
    const widthClass = widthMatch || '';

    const wrapperClasses = `relative ${isFlex1 ? 'flex-1' : ''} ${widthClass} ${containerClassName}`.trim();
    const isInputGlass = className.includes('input-glass');
    const baseInputClass = isInputGlass ? '' : 'input-glass';
    const cleanClassName = className.replace(/\b(flex-1|w-\S+)\b/g, '').trim();
    const inputClasses = `${baseInputClass} w-full ${cleanClassName}`.trim();

    return (
      <div className={wrapperClasses}>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => {
            updateCursor(e);
            onChange?.(e);
          }}
          onKeyUp={(e) => {
            updateCursor(e);
            onKeyUp?.(e);
          }}
          onClick={(e) => {
            updateCursor(e);
            onClick?.(e);
          }}
          onSelect={(e) => {
            updateCursor(e);
            onSelect?.(e);
          }}
          onKeyDown={handleKeyDown}
          onBlur={(e) => {
            // Delay closing to handle click on mention item if needed
            setTimeout(() => setIsOpen(false), 200);
            onBlur?.(e);
          }}
          className={inputClasses}
          {...props}
        />

        {showDropdown && (suggestions.length > 0 || isLoading) && (
          <div
            className="absolute left-0 top-full mt-1.5 z-50 w-full bg-gray-950/95 border border-purple-500/30 rounded-lg shadow-2xl backdrop-blur-md overflow-hidden max-h-60 overflow-y-auto py-1"
            onMouseDown={(e) => e.preventDefault()}
          >
            {isLoading && suggestions.length === 0 ? (
              <div className="px-3 py-2 text-xs text-gray-400 italic">
                Searching wiki mentions...
              </div>
            ) : (
              suggestions.map((item, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <button
                    key={`${item.type}-${item.value}-${index}`}
                    type="button"
                    className={`w-full text-left px-3 py-2 text-xs flex items-center gap-2 transition-colors ${
                      isSelected
                        ? 'bg-purple-600/30 text-purple-200'
                        : 'text-gray-300 hover:bg-white/5'
                    }`}
                    onClick={() => handleSelect(item)}
                    onMouseEnter={() => setSelectedIndex(index)}
                  >
                    {item.type === 'folder' && (
                      <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    {item.type === 'document' && (
                      <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    )}
                    {item.type === 'heading' && (
                      <Hash className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    )}
                    <span className="font-mono truncate">{item.label}</span>
                    <span className="ml-auto text-[10px] text-gray-500 uppercase tracking-wider font-semibold">
                      {item.type}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  }
);

MentionInput.displayName = 'MentionInput';

export default MentionInput;
