import { Icons } from "./icons";
import { Conversation } from "@/types/messages";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Image from "next/image";
import { initialContacts } from "@/data/messages/initial-contacts";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { isOwnerSearch } from "@/lib/messages/recipient-search";
import { siteConfig } from "@/config/site";
import { ContactDrawer } from "./contact-drawer";
import { getInitials } from "@/lib/messages/initials";
import { IOS_GLASS } from "@/system/ios/list-classes";

// Helper to check if we can add more recipients
const hasReachedMaxRecipients = (recipients: string) => {
  const currentRecipients = recipients.split(",").filter((r) => r.trim());
  return currentRecipients.length >= 4;
};

// Helper to validate recipient count
const isValidRecipientCount = (recipients: string[]) => {
  const filtered = recipients.filter(r => r.trim());
  return filtered.length >= 1 && filtered.length <= 4;
};

// Types
interface ChatHeaderProps {
  isNewChat: boolean;
  recipientInput: string;
  setRecipientInput: (value: string) => void;
  onBack?: () => void;
  isMobileView?: boolean;
  activeConversation?: Conversation;
  onUpdateRecipients?: (recipientNames: string[]) => void;
  onCreateConversation?: (recipientNames: string[]) => void;
  onUpdateConversationName?: (name: string) => void;
  onHideAlertsChange?: (hide: boolean) => void;
  unreadCount?: number;
  showCompactNewChat?: boolean;
  setShowCompactNewChat?: (show: boolean) => void;
  isDesktop?: boolean;
}

interface RecipientPillProps {
  recipient: string;
  index: number;
  onRemove: (index: number) => void;
  isMobileView?: boolean;
}

interface RecipientSearchProps {
  searchValue: string;
  setSearchValue: (value: string) => void;
  showResults: boolean;
  selectedIndex: number;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  handlePersonSelect: (person: (typeof initialContacts)[0]) => void;
  setSelectedIndex: (index: number) => void;
  setShowResults: (show: boolean) => void;
  isMobileView?: boolean;
  recipientInput: string;
}

// Sub-components
function RecipientPill({
  recipient,
  index,
  onRemove,
  isMobileView,
}: RecipientPillProps) {
  const trimmedRecipient = recipient.trim();
  if (!trimmedRecipient) return null;

  return (
    <div 
      className={cn("desktop:inline", isMobileView && "w-full")}
      onMouseDown={(e) => {
        // Prevent the mousedown from reaching document level
        e.stopPropagation();
      }}
    >
      <span className="inline-flex items-center px-2 py-1 rounded-lg text-base desktop:text-sm bg-blue-100/50 dark:bg-[#15406B]/50 text-gray-900 dark:text-gray-100">
        {trimmedRecipient}
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRemove(index);
          }}
          onMouseDown={(e) => e.preventDefault()}
          className="ml-1.5 hover:text-red-600 dark:hover:text-red-400"
          aria-label={`Remove ${trimmedRecipient}`}
        >
          <Icons.close className="h-3 w-3" />
        </button>
      </span>
    </div>
  );
}

function RecipientSearch({
  searchValue,
  setSearchValue,
  showResults,
  selectedIndex,
  handleKeyDown,
  handlePersonSelect,
  setSelectedIndex,
  setShowResults,
  isMobileView,
  recipientInput,
}: RecipientSearchProps) {
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLDivElement>(null);

  const ITEM_HEIGHT = 36;  // Height of each item in pixels
  const MAX_VISIBLE_ITEMS = 8;  // Maximum number of items to show before scrolling

  // Focus on mount
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  // Keep selected item in view
  useEffect(() => {
    if (selectedItemRef.current) {
      selectedItemRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  // Filter people based on search value
  const displayPeople = useMemo(() => {
    const currentRecipients = recipientInput
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);

    // Filter out current recipients and by search value
    const filtered = initialContacts.filter((person) => {
      const matchesSearch =
        !searchValue ||
        person.name.toLowerCase().includes(searchValue.toLowerCase());
      const notSelected = !currentRecipients.includes(person.name);
      return matchesSearch && notSelected;
    });

    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [searchValue, recipientInput]);

  const query = searchValue.trim();
  const offerEmail = isOwnerSearch(query);
  const showNoMatch = query !== "" && displayPeople.length === 0;

  return (
    <div
      ref={searchRef}
      // Under iOS the suggestions are rows across the screen, placed against
      // the header rather than this field.
      className={cn("relative ios:static", isMobileView ? "w-full" : "min-w-[250px] flex-1")}
      data-chat-header="true"
    >
      <div className="flex items-center w-full">
        <input
          ref={inputRef}
          type="text"
          value={searchValue}
          onChange={(e) => {
            setSearchValue(e.target.value);
            setShowResults(true);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (!hasReachedMaxRecipients(recipientInput)) {
              setShowResults(true);
            }
          }}
          placeholder="Type to add recipients..."
          className="flex-1 bg-transparent outline-none text-base desktop:text-sm min-w-[120px] w-full select-text ios:text-ios-body ios:placeholder:text-transparent"
          data-chat-header="true"
        />
      </div>

      {showResults && displayPeople.length === 0 && (showNoMatch || offerEmail) && (
        <div
          className="absolute left-0 min-w-[250px] max-w-[300px] top-full mt-1 rounded-md border border-input bg-background shadow-lg z-50 ios:hidden"
          data-dropdown="true"
          onMouseDown={(e) => e.preventDefault()}
        >
          {offerEmail ? (
            <a
              href={`mailto:${siteConfig.email}`}
              className="block p-2 rounded-md can-hover:hover:bg-muted"
            >
              <span className="block text-sm text-[#0A7CFF]">Email {siteConfig.name}</span>
              <span className="block text-xs text-muted-foreground">
                {siteConfig.email} · not an AI chat
              </span>
            </a>
          ) : (
            <p className="p-2 text-sm text-muted-foreground" role="status">
              No contact found
            </p>
          )}
        </div>
      )}

      {showResults && displayPeople.length > 0 && (
        <div
          ref={dropdownRef}
          className="absolute left-0 min-w-[250px] max-w-[300px] top-full mt-1 bg-background rounded-lg shadow-lg z-50 ios:hidden"
          data-dropdown="true"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
        >
          <ScrollArea
            style={{
              height: `${Math.min(displayPeople.length * ITEM_HEIGHT, MAX_VISIBLE_ITEMS * ITEM_HEIGHT)}px`,
            }}
            className="w-full rounded-md border border-input bg-background"
            isMobile={isMobileView}
          >
            <div>
              {displayPeople.map((person, index) => (
                <div
                  key={person.name}
                  ref={selectedIndex === index ? selectedItemRef : null}
                  className={`p-2 cursor-pointer rounded-md ${
                    selectedIndex === index
                      ? "bg-[#0A7CFF] can-hover:hover:bg-[#0A7CFF]"
                      : ""
                  }`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handlePersonSelect(person);
                  }}
                  onMouseEnter={() => {
                    if (!isMobileView) {
                      setSelectedIndex(index);
                    }
                  }}
                  tabIndex={0}
                >
                  <div className="flex flex-col">
                    <span
                      className={`text-sm ${
                        selectedIndex === index
                          ? "text-white"
                          : "text-[#0A7CFF]"
                      }`}
                    >
                      {person.name}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}

      {/* iOS: contacts as rows down the screen, matched letters in bold. */}
      {showResults && (displayPeople.length > 0 || showNoMatch || offerEmail) && (
        <div
          className="absolute inset-x-0 top-full z-50 hidden max-h-[55vh] overflow-y-auto bg-background ios:block"
          data-dropdown="true"
          data-testid="messages-ios-suggestions"
          onMouseDown={(e) => e.preventDefault()}
        >
          {displayPeople.map((person) => (
            <button
              type="button"
              key={person.name}
              className="relative flex w-full items-center gap-3 px-4 py-2.5 text-left after:absolute after:bottom-0 after:left-[4.25rem] after:right-0 after:h-px after:bg-ios-separator"
              onMouseDown={(e) => {
                e.preventDefault();
                handlePersonSelect(person);
              }}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#9BA1AA] to-[#7D828A] text-base font-medium text-white">
                {getInitials(person.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-ios-body text-ios-label">
                  <MatchedName name={person.name} query={query} />
                </span>
                {person.title ? (
                  <span className="block truncate text-ios-subheadline text-ios-secondary-label">{person.title}</span>
                ) : null}
              </span>
            </button>
          ))}
          {displayPeople.length === 0 && offerEmail ? (
            <a href={`mailto:${siteConfig.email}`} className="block px-4 py-3">
              <span className="block text-ios-body text-ios-system-blue">Email {siteConfig.name}</span>
              <span className="block text-ios-subheadline text-ios-secondary-label">
                {siteConfig.email} · not an AI chat
              </span>
            </a>
          ) : null}
          {displayPeople.length === 0 && !offerEmail ? (
            <p className="px-4 py-3 text-ios-body text-ios-secondary-label" role="status">
              No contact found
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** A contact's name with the part that matches what was typed in bold. */
function MatchedName({ name, query }: { name: string; query: string }) {
  const at = query ? name.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (at < 0) return <>{name}</>;
  return (
    <>
      {name.slice(0, at)}
      <span className="font-semibold">{name.slice(at, at + query.length)}</span>
      {name.slice(at + query.length)}
    </>
  );
}

function MobileAvatars({
  recipients,
}: {
  recipients: Array<{ name: string; avatar?: string }>;
}) {
  const getOffset = (index: number, total: number) => {
    if (total === 1) return {};
    const yOffsets = [-4, 2, -2, 0];
    return {
      marginLeft: index === 0 ? "0px" : "-8px",
      transform: `translateY(${yOffsets[index]}px)`,
      zIndex: total - index,
    };
  };

  return (
    <>
      {recipients.slice(0, 4).map((recipient, index) => (
        <div
          key={index}
          className="w-10 h-10 rounded-full overflow-hidden flex-shrink-0"
          style={getOffset(index, recipients.length)}
        >
          {recipient.avatar ? (
            <Image
              src={recipient.avatar}
              alt=""
              width={40}
              height={40}
              className="w-full h-full object-cover"
              unoptimized
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#9BA1AA] to-[#7D828A] relative">
              <span className="relative text-white text-base font-medium">
                {getInitials(recipient.name)}
              </span>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

// Main component
export function ChatHeader({
  isNewChat,
  recipientInput,
  setRecipientInput,
  onBack,
  isMobileView,
  activeConversation,
  onUpdateRecipients,
  onCreateConversation,
  onUpdateConversationName,
  onHideAlertsChange,
  unreadCount,
  showCompactNewChat = false,
  setShowCompactNewChat = () => {},
}: ChatHeaderProps) {
  const [searchValue, setSearchValue] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [isEditMode, setIsEditMode] = useState(false);

  const saveAndExitHeaderEditMode = useCallback(() => {
    const currentRecipients = recipientInput
      .split(",")
      .map((recipient) => recipient.trim())
      .filter(Boolean);

    if (!isValidRecipientCount(currentRecipients)) {
      return false;
    }

    if (isEditMode) {
      setIsEditMode(false);
      onUpdateRecipients?.(currentRecipients);
    } else if (isNewChat) {
      if (!isMobileView) {
        setShowCompactNewChat?.(true);
      }
      onCreateConversation?.(currentRecipients);
    }

    setShowResults(false);
    setSearchValue("");
    setSelectedIndex(-1);
    return true;
  }, [
    isEditMode,
    isMobileView,
    isNewChat,
    onCreateConversation,
    onUpdateRecipients,
    recipientInput,
    setShowCompactNewChat,
  ]);
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!isEditMode && !isNewChat) {
        return;
      }

      const target = event.target;
      const targetElement =
        target instanceof Element
          ? target
          : target instanceof Node
            ? target.parentElement
            : null;

      if (!targetElement) {
        return;
      }

      // Ignore interactions inside chat header controls.
      if (targetElement.closest('[data-dropdown]')) {
        return;
      }
      if (targetElement.closest('button[aria-label^="Remove"]')) {
        return;
      }
      if (targetElement.closest('[data-chat-header="true"]')) {
        return;
      }

      saveAndExitHeaderEditMode();
    };

    window.addEventListener("mousedown", handleClickOutside, true);
    return () => window.removeEventListener("mousedown", handleClickOutside, true);
  }, [isEditMode, isNewChat, saveAndExitHeaderEditMode]);

  // Computed values
  const displayPeople = useMemo(() => {
    const currentRecipients = recipientInput
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);

    // Filter out current recipients and by search value
    const filtered = initialContacts.filter((person) => {
      const matchesSearch =
        !searchValue ||
        person.name.toLowerCase().includes(searchValue.toLowerCase());
      const notSelected = !currentRecipients.includes(person.name);
      return matchesSearch && notSelected;
    });

    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [searchValue, recipientInput]);

  // Handlers
  const updateRecipients = useCallback(() => {
    if (isNewChat || isEditMode) {
      const recipientNames = recipientInput.split(",").filter((r) => r.trim());

      if (isEditMode && recipientNames.length === 0) {
        return;
      }

      if (isNewChat && !isMobileView && recipientNames.length === 0) {
        return;
      }

      if (isEditMode && recipientNames.length > 0 && !searchValue) {
        setIsEditMode(false);
        onUpdateRecipients?.(recipientNames);
      } else if (
        isNewChat &&
        (!isMobileView || recipientNames.length > 0) &&
        !searchValue
      ) {
        onCreateConversation?.(recipientNames);
      }
      if (!searchValue) {
        setSearchValue("");
      }
    }
  }, [
    isNewChat,
    isEditMode,
    recipientInput,
    onUpdateRecipients,
    onCreateConversation,
    isMobileView,
    searchValue,
  ]);

  const handleHeaderClick = (e: React.MouseEvent) => {
    // Prevent clicks on dropdown or pill remove buttons from triggering header click
    const isDropdownClick = (e.target as Element).closest('[data-dropdown]');
    const isPillRemoveClick = (e.target as Element).closest('button[aria-label^="Remove"]');
    if (isDropdownClick || isPillRemoveClick) {
      e.stopPropagation();
      return;
    }

    // Desktop: clicking header in compact mode enters edit mode
    if (!isNewChat && !isEditMode && !isMobileView) {
      setIsEditMode(true);
      const recipients =
        activeConversation?.recipients.map((r) => r.name).join(",") || "";
      setRecipientInput(recipients + ",");
    }
    // Desktop: clicking header in new chat compact mode enters edit mode
    else if (isNewChat && showCompactNewChat && !isMobileView) {
      setShowCompactNewChat?.(false);
      setShowResults(true);
      setSearchValue("");
      setSelectedIndex(-1);
      if (!recipientInput.split(",").filter((r) => r.trim()).length) {
        setRecipientInput("");
      }
    }
    // Mobile: clicking header in compact mode does nothing (handled by ContactDrawer)
  };

  const handlePersonSelect = (person: (typeof initialContacts)[0]) => {
    const currentRecipients = recipientInput
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);

    if (currentRecipients.includes(person.name)) return;

    if (hasReachedMaxRecipients(recipientInput)) {
      return;
    }

    const newValue = recipientInput
      ? recipientInput
          .split(",")
          .filter((r) => r.trim())
          .concat(person.name)
          .join(",")
      : person.name;
    setRecipientInput(newValue + ",");
    setSearchValue("");
    setShowResults(!hasReachedMaxRecipients(newValue));
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();

    if (e.key === "Backspace" && !searchValue) {
      e.preventDefault();
      const recipients = recipientInput.split(",").filter((r) => r.trim());
      if (recipients.length > 0) {
        const newRecipients = recipients.slice(0, -1).join(",");
        setRecipientInput(newRecipients + ",");
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setShowResults(false);
      setSelectedIndex(-1);
      updateRecipients();
      return;
    }

    if (!showResults) return;

    switch (e.key) {
      case "Enter": {
        e.preventDefault();
        if (displayPeople.length === 0) {
          if (isOwnerSearch(searchValue)) {
            window.location.href = `mailto:${siteConfig.email}`;
          }
          return;
        }
        if (selectedIndex >= 0 && selectedIndex < displayPeople.length) {
          handlePersonSelect(displayPeople[selectedIndex]);
        }
        break;
      }
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < displayPeople.length - 1 ? prev + 1 : prev
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > -1 ? prev - 1 : -1));
        break;
    }
  };

  // Effects
  useEffect(() => {
    if (isNewChat) {
      setShowResults(true);
    }
  }, [isNewChat]);

  // Only set recipientInput when ENTERING edit mode, not on every activeConversation change
  const prevIsEditMode = useRef(isEditMode);
  useEffect(() => {
    // Only run when isEditMode changes from false to true
    if (isEditMode && !prevIsEditMode.current && activeConversation?.recipients) {
      setRecipientInput(
        activeConversation.recipients.map((r) => r.name).join(",") + ","
      );
    }
    prevIsEditMode.current = isEditMode;
  }, [isEditMode, activeConversation, setRecipientInput]);

  // Render helpers
  const renderRecipients = () => {
    const recipients = recipientInput.split(",");
    const completeRecipients = recipients.slice(0, -1);
    const totalRecipients = completeRecipients.filter(r => r.trim()).length;

    return completeRecipients.map((recipient, index) => (
      <RecipientPill
        key={`${recipient}-${index}`}
        recipient={recipient}
        index={index}
        onRemove={(index) => {
          // Prevent removing if it's the last recipient
          if (totalRecipients <= 1) {
            return;
          }

          const newRecipients = recipientInput
            .split(",")
            .filter((r) => r.trim())
            .filter((_, i) => i !== index)
            .join(",");
          setRecipientInput(newRecipients + ",");
          
          // Only update recipients if we're not in edit mode and not a new chat
          // (new chats don't have a conversationId yet)
          if (!isEditMode && !isNewChat && onUpdateRecipients) {
            onUpdateRecipients(
              newRecipients.split(",").filter((r) => r.trim())
            );
          }
        }}
        isMobileView={isMobileView}
      />
    ));
  };

  return (
    <div
      className={cn(
        "z-10 flex flex-col w-full bg-background/50 backdrop-blur-md border-b select-none",
        // iOS has no bar here: the buttons and the name float, and the
        // conversation fades out under them.
        "ios:border-b-0 ios:backdrop-blur-none ios:[background:linear-gradient(to_bottom,hsl(var(--background))_55%,transparent)]",
        // New Message is a screen of its own, opaque to the bottom of its field.
        isMobileView && isNewChat && "ios:[background:hsl(var(--background))]"
      )}
    >
      {/* Mobile view */}
      {isMobileView ? (
        <div
          className="flex items-center justify-between px-4 relative min-h-24 py-2"
          onClick={handleHeaderClick}
          data-chat-header="true"
        >
          {/* Back button and unread count */}
          <div className="flex items-center gap-2 flex-1">
            <div className="absolute left-2 top-8 w-12 ios:left-3 ios:top-6 ios:w-auto">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (isNewChat) {
                    setRecipientInput("");
                    setSearchValue("");
                    setShowResults(false);
                  }
                  onBack?.();
                }}
                className={cn(
                  "rounded-sm relative flex items-center gap-2",
                  // A glass capsule: the chevron, and the unread count when there is one.
                  "ios:h-11 ios:min-w-11 ios:justify-center ios:gap-0 ios:rounded-full ios:px-1.5 ios:text-ios-label ios:[&_svg]:h-6 ios:[&_svg]:w-6",
                  IOS_GLASS
                )}
                aria-label="Back to conversations"
              >
                <Icons.back size={32} />
                {unreadCount ? (
                  <div className="bg-[#0A7CFF] text-white rounded-full min-w-[20px] h-5 px-1.5 flex items-center justify-center text-xs font-medium -ml-4 ios:ml-0 ios:mr-1.5 ios:bg-transparent ios:px-0 ios:text-ios-body ios:font-normal ios:text-ios-label">
                    {unreadCount}
                  </div>
                ) : null}
              </button>
            </div>
            {/* Mobile new chat or edit view */}
            {(isNewChat && !showCompactNewChat) || isEditMode ? (
              <div
                className="flex-1 pl-16 ios:pl-[4.25rem]"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className={cn(
                    "flex items-center gap-1 flex-wrap py-6",
                    // Not glass: a backdrop filter would make this capsule the
                    // box the suggestion rows are placed against.
                    "ios:my-4 ios:min-h-11 ios:rounded-[1.375rem] ios:border ios:border-ios-separator ios:bg-ios-tertiary-system-background ios:py-1.5 ios:pl-3.5 ios:pr-3"
                  )}
                >
                  <div className="absolute left-16 top-9 ios:static">
                    <span className="text-base desktop:text-sm text-muted-foreground">
                      To:
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 flex-1 items-center pl-4 ios:pl-1">
                    {renderRecipients()}
                    {recipientInput.split(",").filter((r) => r.trim()).length <
                      4 && (
                      <RecipientSearch
                        searchValue={searchValue}
                        setSearchValue={setSearchValue}
                        showResults={showResults}
                        selectedIndex={selectedIndex}
                        handleKeyDown={handleKeyDown}
                        handlePersonSelect={handlePersonSelect}
                        setSelectedIndex={setSelectedIndex}
                        setShowResults={setShowResults}
                        isMobileView={isMobileView}
                        recipientInput={recipientInput}
                      />
                    )}
                  </div>
                </div>
              </div>
            ) : (
              // Mobile avatar view
              <div
                className="flex absolute left-1/2 -translate-x-1/2 transform"
                onClick={handleHeaderClick}
                data-chat-header="true"
              >
                <div className="flex flex-col items-center">
                  <div className="flex items-center py-2">
                    <MobileAvatars
                      recipients={
                        isNewChat
                          ? recipientInput
                              .split(",")
                              .filter((r) => r.trim())
                              .map((name) => ({ name }))
                          : activeConversation?.recipients || []
                      }
                    />
                  </div>
                  <span className="text-xs flex items-center">
                    {isMobileView && !isNewChat && activeConversation && (
                      <ContactDrawer
                        recipientCount={activeConversation.recipients.length}
                        recipients={
                          activeConversation?.recipients.map((recipient) => {
                            const contact = initialContacts.find(
                              (p) => p.name === recipient.name
                            );
                            return {
                              name: recipient.name,
                              avatar: recipient.avatar,
                              bio: contact?.bio,
                              title: contact?.title,
                            };
                          }) || []
                        }
                        onUpdateName={onUpdateConversationName}
                        conversationName={activeConversation.name}
                        onAddContact={() => {
                          setIsEditMode(true);
                        }}
                        onHideAlertsChange={onHideAlertsChange}
                        hideAlerts={activeConversation.hideAlerts}
                      />
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        // Desktop View
        <div
          className="flex items-center justify-between px-4 relative min-h-16"
          onClick={handleHeaderClick}
          data-chat-header="true"
        >
          {/* Desktop new chat or edit view */}
          {(isNewChat && !showCompactNewChat) || isEditMode ? (
            <div className="flex items-start gap-2 flex-1 min-w-0" data-recipient-pills onClick={(e) => e.stopPropagation()}>
              <span className="text-sm text-muted-foreground flex-shrink-0 leading-8 pt-4">
                To:
              </span>
              <div className="flex flex-wrap gap-1 flex-1 items-center min-h-8 py-4 min-w-0">
                {renderRecipients()}
                {recipientInput.split(",").filter((r) => r.trim()).length <
                  4 && (
                  <RecipientSearch
                    searchValue={searchValue}
                    setSearchValue={setSearchValue}
                    showResults={showResults}
                    selectedIndex={selectedIndex}
                    handleKeyDown={handleKeyDown}
                    handlePersonSelect={handlePersonSelect}
                    setSelectedIndex={setSelectedIndex}
                    setShowResults={setShowResults}
                    isMobileView={isMobileView}
                    recipientInput={recipientInput}
                  />
                )}
              </div>
            </div>
          ) : (
            // Desktop compact view
            <div
              className="flex items-center flex-1"
              onClick={handleHeaderClick}
              data-chat-header="true"
            >
              <span className="text-sm">
                <span className="text-muted-foreground">To: </span>
                {(() => {
                  if (!isNewChat && activeConversation?.name) {
                    return activeConversation.name;
                  }
                  const recipients =
                    activeConversation?.recipients.map((r) => r.name) || [];
                  return recipients.length <= 3
                    ? recipients.join(", ")
                    : `${recipients[0]}, ${recipients[1]}, ${
                        recipients[2]
                      } +${recipients.length - 3}`;
                })()}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
