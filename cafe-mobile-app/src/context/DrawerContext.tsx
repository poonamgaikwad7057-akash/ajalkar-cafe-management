import React, { createContext, useContext, useState, useCallback } from 'react';

interface DrawerContextType {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  isNotifOpen: boolean;
  openNotifDrawer: () => void;
  closeNotifDrawer: () => void;
  notifBadgeCount: number;
  setNotifBadgeCount: (count: number) => void;
}

const DrawerContext = createContext<DrawerContextType>({
  isOpen: false,
  openDrawer: () => {},
  closeDrawer: () => {},
  toggleDrawer: () => {},
  isNotifOpen: false,
  openNotifDrawer: () => {},
  closeNotifDrawer: () => {},
  notifBadgeCount: 0,
  setNotifBadgeCount: () => {},
});

export const useDrawer = () => useContext(DrawerContext);

export const DrawerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifBadgeCount, setNotifBadgeCount] = useState(0);

  const openDrawer = useCallback(() => {
    setIsNotifOpen(false);
    setIsOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleDrawer = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const openNotifDrawer = useCallback(() => {
    setIsOpen(false);
    setIsNotifOpen(true);
  }, []);

  const closeNotifDrawer = useCallback(() => {
    setIsNotifOpen(false);
  }, []);

  return (
    <DrawerContext.Provider
      value={{
        isOpen,
        openDrawer,
        closeDrawer,
        toggleDrawer,
        isNotifOpen,
        openNotifDrawer,
        closeNotifDrawer,
        notifBadgeCount,
        setNotifBadgeCount,
      }}
    >
      {children}
    </DrawerContext.Provider>
  );
};
