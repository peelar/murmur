import { Toast } from "@base-ui/react/toast";
import { XIcon } from "@phosphor-icons/react";

import { t } from "../../client/i18n/messages.js";
import { Button } from "./button.js";

import styles from "./toasts.module.css";

const ToastList = () => {
  const { toasts } = Toast.useToastManager();

  return toasts.map((toast) => (
    <Toast.Root className={styles.toast} key={toast.id} toast={toast}>
      <Toast.Content className={styles.content}>
        <div className={styles.text}>
          <Toast.Title className={styles.title} />
          <Toast.Description className={styles.description} />
        </div>
        <Toast.Close
          aria-label={t.common.dismiss}
          render={<Button size="small" tone="quiet" />}
        >
          <XIcon size={16} />
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
};

export const Toaster = () => (
  <Toast.Portal>
    <Toast.Viewport className={styles.viewport}>
      <ToastList />
    </Toast.Viewport>
  </Toast.Portal>
);

export const useNotify = () => Toast.useToastManager().add;
