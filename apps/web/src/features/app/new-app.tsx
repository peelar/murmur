import { useEffect } from "react";
import { useParams } from "react-router";

import { useRecorder } from "../../client/recorder.js";
import { RecordSheet } from "../record/record-sheet.js";

const NEW_APP = "/";

const leave = (hash: string) => {
  window.location.replace(`${NEW_APP}${hash}`);
};

export const ToTimeline = () => {
  useEffect(() => {
    leave(window.location.hash.replace(/^#\/?$/u, ""));
  }, []);

  return null;
};

export const ToNote = () => {
  const { id = "" } = useParams();

  useEffect(() => {
    leave(`#/n/${id}`);
  }, [id]);

  return null;
};

export const RecordPage = () => {
  const recorder = useRecorder();

  return (
    <RecordSheet
      onOpenChange={(open) => {
        if (!open) {
          leave("");
        }
      }}
      open
      recorder={recorder}
    />
  );
};
