import Add from '@mui/icons-material/Add';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import MoreVert from '@mui/icons-material/MoreVert';
import Remove from '@mui/icons-material/Remove';
import {
  Alert,
  Box,
  Button,
  Dialog,
  IconButton,
  LinearProgress,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useIntl } from 'react-intl';

import type { ProductImage } from '../api/types.gen';
import { UndoSnackbar } from '../components/undo-snackbar';
import { api, ApiError, isRevisionRefusal, messageFor } from '../lib/api';
import { openDialog } from '../lib/open-dialog';
import { useFailureWords } from '../lib/use-failure-words';
import { rem } from '../theme/rem';
import { uploadProductImage, type UploadState } from './upload-image';

/** ADR-062's limit, as the server holds it. */
const MAX_IMAGES = 8;

/**
 * Tries again across the line (ADR-062, amended for #917): after 5, 15
 * and 45 seconds, each wait made longer by a random part of up to half of
 * itself, so two galleries do not come back at the same moment.
 */
const RETRIES = 3;
const retryWait = (attempt: number) =>
  5000 * 3 ** (attempt - 1) * (1 + Math.random() / 2);

interface Upload {
  key: string;
  name: string;
  state:
    | UploadState
    | { stage: 'waiting' }
    | { stage: 'retrying'; attempt: number }
    | { stage: 'failed'; failure: unknown };
}

/**
 * Whether a failure is the API away rather than a refusal: a 502, a 503, a
 * 504, or no answer at all. Never one about the tab's version (ADR-081).
 */
function isAway(caught: unknown): boolean {
  if (caught instanceof TypeError) return true;
  if (!(caught instanceof ApiError)) return false;
  // The guard's false branch would narrow ApiError away: read as a flag.
  const aboutVersion: boolean = isRevisionRefusal(caught);
  return !aboutVersion && [502, 503, 504].includes(caught.status);
}

/**
 * Why an upload was not added, worded as the row renders: an outdated
 * tab's refusal says what is true now, not when it came (ADR-081).
 */
function UploadFailure({ failure }: { failure: unknown }) {
  return (
    <Typography variant="body2" color="error">
      {useFailureWords(failure)}
    </Typography>
  );
}

const src = (fileId: string, size: 'thumb' | 'display' | 'full') =>
  `/api/v1/files/${fileId}?size=${size}`;

/**
 * A product's gallery (ADR-062): the cover large, the rest as thumbnails,
 * and for whoever may change the product, adding (chosen, dropped or
 * pasted, several at once, sent one after another, each with its progress
 * and tried again while the API is away), a menu on each image
 * (Make cover, Move left, Move right, Remove), dragging to reorder, and
 * Remove that can be undone. Clicking an image opens it at full size.
 */
export function ProductGallery({
  productId,
  productName,
  images: saved,
  canEdit,
}: {
  productId: string;
  productName: string;
  images: ProductImage[];
  canEdit: boolean;
}) {
  const intl = useIntl();
  const [images, setImages] = useState(saved);
  const [selected, setSelected] = useState(0);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; index: number }>();
  const [viewing, setViewing] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropping, setDropping] = useState(false);
  const [pending, setPending] = useState<ProductImage | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  // The removal waiting out its undo, for leaving the page to send.
  const waiting = useRef<ProductImage | null>(null);
  // Removals sent and not yet answered, which an add or a move waits for.
  const removing = useRef(new Set<Promise<{ failure: unknown } | null>>());
  const input = useRef<HTMLInputElement>(null);

  const active = uploads.filter((upload) => upload.state.stage !== 'failed');
  const room = MAX_IMAGES - images.length - active.length;

  const describe = (index: number, total = images.length) =>
    intl.formatMessage(
      {
        id: 'products.gallery.alt',
        defaultMessage:
          '{name}, image {position} of {total}{cover, select, true {, the cover} other {}}',
      },
      {
        name: productName,
        position: index + 1,
        total,
        cover: index === 0 ? 'true' : 'false',
      },
    );

  // The line (ADR-062, amended for #917): one image sent at a time, the
  // rest waiting in the order chosen; the tries again counted across it.
  const line = useRef<{ key: string; file: File }[]>([]);
  const sending = useRef(false);
  const triesSpent = useRef(0);

  /**
   * Sends a removal whose undo has passed. One the server refuses, or that
   * never reaches it, puts the image back where it was, with its error.
   */
  const commitRemoval = useCallback(
    (image: ProductImage, keepalive = false) => {
      const sent = api(`/products/${productId}/images/${image.fileId}`, {
        method: 'DELETE',
        // Leaving the page: the request outlives it.
        keepalive,
      }).then(
        () => null,
        (caught: unknown) => {
          setImages((all) => [...all, image].sort(byPosition));
          setError(messageFor(caught));
          return { failure: caught };
        },
      );
      removing.current.add(sent);
      void sent.finally(() => removing.current.delete(sent));
    },
    [productId],
  );

  /** Settles a removal waiting out its undo: sent once, its message gone. */
  const sendWaiting = useCallback(
    (keepalive = false) => {
      if (waiting.current) commitRemoval(waiting.current, keepalive);
      waiting.current = null;
      setPending(null);
    },
    [commitRemoval],
  );

  /**
   * Before an add or a move: a waiting removal is sent and answered first,
   * so the server's list and the screen's agree. The first failure, if one
   * failed.
   */
  const removalsAnswered = useCallback(async () => {
    sendWaiting();
    const answers = await Promise.all([...removing.current]);
    return answers.find((answer) => answer !== null) ?? null;
  }, [sendWaiting]);

  /**
   * Adds an uploaded file. An add tried again and answered 409 may mean
   * the first try arrived: the images are read again, and the file there
   * counts as added.
   */
  const attach = useCallback(
    async (fileId: string, again: boolean) => {
      try {
        const { images: next } = await api<{ images: ProductImage[] }>(
          `/products/${productId}/images`,
          { method: 'POST', body: JSON.stringify({ fileId }) },
        );
        return next;
      } catch (caught) {
        if (again && caught instanceof ApiError && caught.status === 409) {
          const { images: next } = await api<{ images: ProductImage[] }>(
            `/products/${productId}`,
          );
          if (next.some((image) => image.fileId === fileId)) return next;
        }
        throw caught;
      }
    },
    [productId],
  );

  /** One file: uploaded, then added; its own row says how it is going. */
  const addOne = useCallback(
    async (key: string, file: File) => {
      const update = (state: Upload['state']) =>
        setUploads((all) =>
          all.map((upload) =>
            upload.key === key ? { ...upload, state } : upload,
          ),
        );
      let fileId: string | undefined;
      let addTried = false;
      update({ stage: 'uploading', percent: 0 });

      for (;;) {
        try {
          if (fileId === undefined) {
            fileId = await uploadProductImage(file, update);
          } else {
            update({ stage: 'sizing' });
          }
          const refused = await removalsAnswered();
          if (refused) {
            update({ stage: 'failed', failure: refused.failure });
            return;
          }
          const again = addTried;
          addTried = true;
          setImages(await attach(fileId, again));
          setUploads((all) => all.filter((upload) => upload.key !== key));
          triesSpent.current = 0;
          return;
        } catch (caught) {
          if (!isAway(caught) || triesSpent.current >= RETRIES) {
            update({ stage: 'failed', failure: caught });
            return;
          }
          triesSpent.current += 1;
          update({ stage: 'retrying', attempt: triesSpent.current });
          await new Promise((done) =>
            setTimeout(done, retryWait(triesSpent.current)),
          );
        }
      }
    },
    [attach, removalsAnswered],
  );

  const sendLine = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    for (let next = line.current.shift(); next; next = line.current.shift()) {
      await addOne(next.key, next.file);
    }
    sending.current = false;
  }, [addOne]);

  const addFiles = useCallback(
    (files: File[]) => {
      // Never more than the gallery has room for; the rest are not sent.
      const joining = files.slice(0, Math.max(room, 0)).map((file) => ({
        key: `${file.name}-${crypto.randomUUID()}`,
        file,
      }));
      if (joining.length === 0) return;
      line.current.push(...joining);
      setUploads((all) => [
        ...all,
        ...joining.map(({ key, file }) => ({
          key,
          name: file.name,
          state: { stage: 'waiting' } as const,
        })),
      ]);
      void sendLine();
    },
    [sendLine, room],
  );

  // Paste adds whatever image the clipboard holds (ADR-062).
  useEffect(() => {
    if (!canEdit) return;
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const pasted = [...(event.clipboardData?.files ?? [])].filter((file) =>
        file.type.startsWith('image/'),
      );
      if (pasted.length > 0) {
        event.preventDefault();
        addFiles(pasted);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [canEdit, addFiles]);

  // Leaving the page sends a removal still waiting out its undo: a move to
  // another page of the app unmounts the gallery; a reload, a closed tab or
  // a typed address ends the page without unmounting it (#948).
  useEffect(() => {
    const onPageHide = () => sendWaiting(true);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      if (waiting.current) commitRemoval(waiting.current);
    };
  }, [commitRemoval, sendWaiting]);

  function remove(index: number) {
    const image = images[index];
    // One undo at a time: an earlier removal is sent now.
    if (waiting.current) commitRemoval(waiting.current);
    setImages((all) => all.filter((_, at) => at !== index));
    setSelected(0);
    setPending(image);
    waiting.current = image;
  }

  // The image's own menu went with it, and focus with the menu: it goes to
  // Undo, the one thing left to do about the removal, and holds the message
  // while it is there.
  useEffect(() => {
    if (pending) undoButton.current?.focus();
  }, [pending]);

  function undo() {
    const image = waiting.current;
    if (image) setImages((all) => [...all, image].sort(byPosition));
    waiting.current = null;
    setPending(null);
  }

  async function reorder(next: ProductImage[]) {
    const previous = images;
    if (await removalsAnswered()) return;
    setImages(next);
    try {
      const { images: stored } = await api<{ images: ProductImage[] }>(
        `/products/${productId}/images`,
        {
          method: 'PUT',
          body: JSON.stringify({ fileIds: next.map((image) => image.fileId) }),
        },
      );
      setImages(stored);
    } catch (caught) {
      setImages(previous);
      setError(messageFor(caught));
    }
  }

  const moved = (from: number, to: number) => {
    const next = [...images];
    const [image] = next.splice(from, 1);
    next.splice(to, 0, image);
    return next;
  };

  function onChoose(event: ChangeEvent<HTMLInputElement>) {
    addFiles([...(event.target.files ?? [])]);
    event.target.value = '';
  }

  function onDropFiles(event: DragEvent) {
    event.preventDefault();
    setDropping(false);
    if (dragging !== null) return;
    addFiles(
      [...event.dataTransfer.files].filter((file) =>
        file.type.startsWith('image/'),
      ),
    );
  }

  const chooser = (
    <input
      ref={input}
      hidden
      type="file"
      multiple
      accept="image/png,image/jpeg,image/webp"
      onChange={onChoose}
    />
  );

  const addButton = canEdit && (
    <Button
      variant="contained"
      startIcon={<ImageOutlined />}
      onClick={() => input.current?.click()}
      disabled={room <= 0}
    >
      {intl.formatMessage({
        id: 'products.gallery.add',
        defaultMessage: 'Add images',
      })}
    </Button>
  );

  const uploadRows = uploads.length > 0 && (
    <Stack spacing={1}>
      {uploads.map((upload) => (
        <Paper key={upload.key} variant="outlined" sx={{ p: 1.5 }}>
          <Stack
            direction="row"
            spacing={2}
            sx={{ justifyContent: 'space-between' }}
          >
            <Typography noWrap sx={{ fontWeight: 600, minWidth: 0, flex: 1 }}>
              {upload.name}
            </Typography>
            <Typography
              color={upload.state.stage === 'failed' ? 'error' : 'primary'}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {upload.state.stage === 'uploading'
                ? intl.formatMessage(
                    {
                      id: 'products.gallery.uploading',
                      defaultMessage: 'Uploading {percent}%',
                    },
                    { percent: upload.state.percent },
                  )
                : upload.state.stage === 'sizing'
                  ? intl.formatMessage({
                      id: 'products.gallery.sizing',
                      defaultMessage: 'Making sizes…',
                    })
                  : upload.state.stage === 'waiting'
                    ? intl.formatMessage({
                        id: 'products.gallery.waiting',
                        defaultMessage: 'Waiting',
                      })
                    : upload.state.stage === 'retrying'
                      ? intl.formatMessage(
                          {
                            id: 'products.gallery.retrying',
                            defaultMessage:
                              'Trying again, {attempt} of {total}',
                          },
                          { attempt: upload.state.attempt, total: RETRIES },
                        )
                      : intl.formatMessage({
                          id: 'products.gallery.failed',
                          defaultMessage: 'Not added',
                        })}
            </Typography>
            {upload.state.stage === 'failed' && (
              <IconButton
                size="small"
                aria-label={intl.formatMessage({
                  id: 'common.close',
                  defaultMessage: 'Close',
                })}
                onClick={() =>
                  setUploads((all) =>
                    all.filter((other) => other.key !== upload.key),
                  )
                }
                sx={{ my: -0.5 }}
              >
                <Close fontSize="small" />
              </IconButton>
            )}
          </Stack>
          {upload.state.stage === 'failed' ? (
            <UploadFailure failure={upload.state.failure} />
          ) : upload.state.stage === 'waiting' ||
            upload.state.stage === 'retrying' ? null : (
            <LinearProgress
              variant={
                upload.state.stage === 'uploading'
                  ? 'determinate'
                  : 'indeterminate'
              }
              value={
                upload.state.stage === 'uploading'
                  ? upload.state.percent
                  : undefined
              }
              sx={{ mt: 1 }}
            />
          )}
        </Paper>
      ))}
    </Stack>
  );

  const limitNote = canEdit && (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {room <= 0
        ? intl.formatMessage(
            {
              id: 'products.gallery.full',
              defaultMessage: '{count} of {max}. Remove one to add another.',
            },
            { count: images.length, max: MAX_IMAGES },
          )
        : intl.formatMessage(
            {
              id: 'products.gallery.hint',
              defaultMessage:
                'Up to {max} photos, each up to 20\u00a0MB (PNG, JPEG or WebP). Drag photos here, paste one, or on a phone use the camera. Drag a thumbnail, or use its menu, to change the order.',
            },
            { max: MAX_IMAGES },
          )}
    </Typography>
  );

  const heading = (
    <Typography variant="h6" component="h2">
      {intl.formatMessage({
        id: 'products.gallery.title',
        defaultMessage: 'Images',
      })}
      <Typography component="span" sx={{ color: 'text.secondary', ml: 1 }}>
        {intl.formatMessage(
          {
            id: 'products.gallery.count',
            defaultMessage: '{count} of {max}',
          },
          { count: images.length, max: MAX_IMAGES },
        )}
      </Typography>
    </Typography>
  );

  // Nothing to show anyone who cannot add.
  if (images.length === 0 && !canEdit) return null;
  const currentIndex = Math.min(selected, images.length - 1);
  const current = images[currentIndex];

  return (
    <Paper
      variant="outlined"
      component="section"
      onDragOver={(event) => {
        if (!canEdit || dragging !== null) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={canEdit ? onDropFiles : undefined}
      sx={{
        p: { xs: 2, sm: 3 },
        ...(dropping
          ? { borderColor: 'primary.main', borderStyle: 'dashed' }
          : {}),
      }}
    >
      {chooser}
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {images.length === 0 ? (
        <Stack spacing={2}>
          {heading}
          <Stack
            spacing={1.5}
            sx={{
              alignItems: 'center',
              textAlign: 'center',
              py: 5,
              px: 2,
              border: 2,
              borderStyle: 'dashed',
              borderColor: 'primary.light',
              borderRadius: 2,
            }}
          >
            <ImageOutlined color="primary" sx={{ fontSize: 44 }} />
            <Typography sx={{ fontWeight: 600 }}>
              {intl.formatMessage({
                id: 'products.gallery.empty',
                defaultMessage: 'Drag photos here',
              })}
            </Typography>
            {addButton}
            {limitNote}
          </Stack>
          {uploadRows}
        </Stack>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              md: '420px minmax(0, 1fr)',
            },
            gap: 3,
            alignItems: 'start',
          }}
        >
          <Stack spacing={1.5}>
            <Box
              component="button"
              type="button"
              onClick={openDialog(() => setViewing(currentIndex))}
              aria-label={intl.formatMessage(
                {
                  id: 'products.gallery.open',
                  defaultMessage: 'Open {image} at full size',
                },
                { image: describe(currentIndex) },
              )}
              sx={{
                p: 0,
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                overflow: 'hidden',
                cursor: 'zoom-in',
                bgcolor: 'background.default',
              }}
            >
              <Box
                component="img"
                src={src(current.fileId, 'display')}
                alt={describe(currentIndex)}
                sx={{
                  display: 'block',
                  width: '100%',
                  aspectRatio: '1',
                  objectFit: 'contain',
                }}
              />
            </Box>
            <Stack
              direction="row"
              spacing={1}
              useFlexGap
              sx={{ flexWrap: 'wrap' }}
            >
              {images.map((image, index) => (
                <Box key={image.fileId} sx={{ position: 'relative' }}>
                  <Box
                    component="button"
                    type="button"
                    draggable={canEdit}
                    onDragStart={() => setDragging(index)}
                    onDragEnd={() => setDragging(null)}
                    onDragOver={(event: DragEvent) => {
                      if (dragging !== null) event.preventDefault();
                    }}
                    onDrop={(event: DragEvent) => {
                      event.preventDefault();
                      event.stopPropagation();
                      if (dragging !== null && dragging !== index) {
                        void reorder(moved(dragging, index));
                      }
                      setDragging(null);
                    }}
                    onClick={() => setSelected(index)}
                    aria-label={describe(index)}
                    aria-pressed={index === currentIndex}
                    sx={{
                      p: 0,
                      width: 76,
                      height: 76,
                      borderRadius: 1.5,
                      overflow: 'hidden',
                      border: index === currentIndex ? 2 : 1,
                      borderColor:
                        index === currentIndex ? 'primary.main' : 'divider',
                      cursor: canEdit ? 'grab' : 'pointer',
                      bgcolor: 'background.default',
                    }}
                  >
                    <Box
                      component="img"
                      src={src(image.fileId, 'thumb')}
                      alt=""
                      loading="lazy"
                      sx={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                  </Box>
                  {canEdit && (
                    <IconButton
                      size="small"
                      aria-label={intl.formatMessage(
                        {
                          id: 'products.gallery.menu',
                          defaultMessage: 'Options for {image}',
                        },
                        { image: describe(index) },
                      )}
                      onClick={(event) =>
                        setMenu({ anchor: event.currentTarget, index })
                      }
                      sx={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        bgcolor: 'background.paper',
                        '&:hover': { bgcolor: 'background.paper' },
                      }}
                    >
                      <MoreVert fontSize="small" />
                    </IconButton>
                  )}
                </Box>
              ))}
            </Stack>
          </Stack>

          <Stack spacing={1.5}>
            {heading}
            <Typography sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'products.gallery.about',
                defaultMessage:
                  'The first is the cover, shown beside the name in lists. Click any image to see it at full size and zoom in.',
              })}
            </Typography>
            {canEdit && <Box>{addButton}</Box>}
            {limitNote}
            {uploadRows}
          </Stack>
        </Box>
      )}

      {menu && (
        <Menu open anchorEl={menu.anchor} onClose={() => setMenu(undefined)}>
          <MenuItem
            disabled={menu.index === 0}
            onClick={() => {
              void reorder(moved(menu.index, 0));
              setMenu(undefined);
            }}
          >
            {intl.formatMessage({
              id: 'products.gallery.makeCover',
              defaultMessage: 'Make cover',
            })}
          </MenuItem>
          <MenuItem
            disabled={menu.index === 0}
            onClick={() => {
              void reorder(moved(menu.index, menu.index - 1));
              setMenu(undefined);
            }}
          >
            {intl.formatMessage({
              id: 'products.gallery.moveLeft',
              defaultMessage: 'Move left',
            })}
          </MenuItem>
          <MenuItem
            disabled={menu.index === images.length - 1}
            onClick={() => {
              void reorder(moved(menu.index, menu.index + 1));
              setMenu(undefined);
            }}
          >
            {intl.formatMessage({
              id: 'products.gallery.moveRight',
              defaultMessage: 'Move right',
            })}
          </MenuItem>
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => {
              remove(menu.index);
              setMenu(undefined);
            }}
          >
            {intl.formatMessage({
              id: 'products.gallery.remove',
              defaultMessage: 'Remove',
            })}
          </MenuItem>
        </Menu>
      )}

      {/* Undo's time, held while focus or the pointer is on it and run
          again once both have left, or its Close: either sends the
          removal. One per removal. */}
      <UndoSnackbar
        key={pending?.fileId}
        open={pending !== null}
        onClose={(_event, reason) => {
          // A click elsewhere is somebody carrying on, not deciding.
          if (reason !== 'clickaway') sendWaiting();
        }}
        message={intl.formatMessage({
          id: 'products.gallery.removed',
          defaultMessage: 'Image removed',
        })}
        undoLabel={intl.formatMessage({
          id: 'products.gallery.undo',
          defaultMessage: 'Undo',
        })}
        onUndo={undo}
        undoRef={undoButton}
      />

      {viewing !== null && images[viewing] && (
        <Viewer
          images={images}
          index={viewing}
          describe={describe}
          onMove={setViewing}
          onClose={() => setViewing(null)}
        />
      )}
    </Paper>
  );
}

function byPosition(a: ProductImage, b: ProductImage): number {
  return a.position - b.position;
}

/** How far the viewer zooms, and by how much a button or a wheel turn. */
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.2;

/**
 * One image at full size (ADR-062), as the canvas drew it: zoom with the
 * − and + buttons, the scroll wheel, a pinch or a double-click; drag to
 * look around once zoomed; ← → and a swipe move between images; Esc
 * closes.
 */
function Viewer({
  images,
  index,
  describe,
  onMove,
  onClose,
}: {
  images: ProductImage[];
  index: number;
  describe: (index: number) => string;
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const intl = useIntl();
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  // While a finger or the mouse moves it, the image follows without easing.
  const [dragging, setDragging] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  // Pointers down now, for a drag, a swipe or a pinch.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number;
    startY: number;
    from: { x: number; y: number };
    pinch: number | null;
    scaleAtPinch: number;
  } | null>(null);
  const image = images[index];

  /** Within the frame: a zoomed image never slides out of view. */
  const clamped = useCallback(
    (next: { x: number; y: number }, atScale: number) => {
      const box = frame.current?.getBoundingClientRect();
      if (!box || atScale <= 1) return { x: 0, y: 0 };
      const maxX = ((atScale - 1) * box.width) / 2;
      const maxY = ((atScale - 1) * box.height) / 2;
      return {
        x: Math.min(maxX, Math.max(-maxX, next.x)),
        y: Math.min(maxY, Math.max(-maxY, next.y)),
      };
    },
    [],
  );

  const zoomTo = useCallback(
    (next: number) => {
      const bounded = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
      setScale(bounded);
      setOffset((current) => clamped(current, bounded));
    },
    [clamped],
  );

  const go = useCallback(
    (step: number) => {
      setScale(1);
      setOffset({ x: 0, y: 0 });
      onMove((index + step + images.length) % images.length);
    },
    [index, images.length, onMove],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === 'ArrowRight') go(1);
      if (event.key === '+' || event.key === '=') zoomTo(scale + ZOOM_STEP);
      if (event.key === '-') zoomTo(scale - ZOOM_STEP);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, scale, zoomTo]);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const controlSx = {
    border: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 1.5,
  };

  return (
    <Dialog
      open
      fullScreen
      onClose={onClose}
      aria-label={describe(index)}
      slotProps={{
        paper: {
          // It only shows a picture: no amber line (ADR-081).
          component: 'div',
          sx: { bgcolor: 'rgba(12, 15, 20, 0.96)', color: '#FFFFFF' },
        },
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{ p: 2, alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography>{describe(index)}</Typography>
        <Stack direction="row" spacing={1}>
          <Button
            color="inherit"
            variant="outlined"
            href={src(image.fileId, 'full')}
            download
          >
            {intl.formatMessage({
              id: 'products.gallery.download',
              defaultMessage: 'Download',
            })}
          </Button>
          <IconButton
            color="inherit"
            onClick={onClose}
            sx={controlSx}
            aria-label={intl.formatMessage({
              id: 'common.close',
              defaultMessage: 'Close',
            })}
          >
            <Close />
          </IconButton>
        </Stack>
      </Stack>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: 'grid',
          gridTemplateColumns: 'auto minmax(0, 1fr) auto',
          alignItems: 'center',
          gap: 1,
          px: 1,
        }}
      >
        <IconButton
          color="inherit"
          onClick={() => go(-1)}
          disabled={images.length < 2}
          aria-label={intl.formatMessage({
            id: 'products.gallery.previous',
            defaultMessage: 'Previous image',
          })}
        >
          <ChevronLeft fontSize="large" />
        </IconButton>
        <Box
          ref={frame}
          onWheel={(event) =>
            zoomTo(scale + (event.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP))
          }
          onDoubleClick={() => zoomTo(scale > 1 ? 1 : 2)}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            setDragging(true);
            gesture.current = {
              startX: event.clientX,
              startY: event.clientY,
              from: offset,
              pinch: pointers.current.size === 2 ? distance() : null,
              scaleAtPinch: scale,
            };
          }}
          onPointerMove={(event) => {
            if (!pointers.current.has(event.pointerId) || !gesture.current) {
              return;
            }
            pointers.current.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            const now = gesture.current;
            if (pointers.current.size === 2 && now.pinch) {
              zoomTo((now.scaleAtPinch * distance()) / now.pinch);
            } else if (scale > 1) {
              setOffset(
                clamped(
                  {
                    x: now.from.x + event.clientX - now.startX,
                    y: now.from.y + event.clientY - now.startY,
                  },
                  scale,
                ),
              );
            }
          }}
          onPointerUp={(event) => {
            const now = gesture.current;
            pointers.current.delete(event.pointerId);
            if (pointers.current.size > 0) return;
            gesture.current = null;
            setDragging(false);
            // Not zoomed: a long enough sideways drag is a swipe.
            if (now && scale === 1 && now.pinch === null) {
              const moved = event.clientX - now.startX;
              if (Math.abs(moved) > 60) go(moved < 0 ? 1 : -1);
            }
          }}
          onPointerCancel={(event) => {
            pointers.current.delete(event.pointerId);
            gesture.current = null;
            setDragging(false);
          }}
          sx={{
            height: '100%',
            overflow: 'hidden',
            touchAction: 'none',
            cursor: scale > 1 ? 'grab' : 'zoom-in',
            '&:active': { cursor: scale > 1 ? 'grabbing' : 'zoom-in' },
          }}
        >
          <Box
            component="img"
            src={src(image.fileId, 'full')}
            alt={describe(index)}
            draggable={false}
            sx={{
              display: 'block',
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              transition: dragging ? 'none' : 'transform 120ms ease-out',
              userSelect: 'none',
            }}
          />
        </Box>
        <IconButton
          color="inherit"
          onClick={() => go(1)}
          disabled={images.length < 2}
          aria-label={intl.formatMessage({
            id: 'products.gallery.next',
            defaultMessage: 'Next image',
          })}
        >
          <ChevronRight fontSize="large" />
        </IconButton>
      </Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={{ xs: 1, sm: 2 }}
        sx={{
          p: 1.5,
          alignItems: 'center',
          justifyContent: 'center',
          color: '#C9D0DC',
        }}
      >
        <Typography variant="body2" sx={{ textAlign: 'center' }}>
          {scale > 1
            ? intl.formatMessage({
                id: 'products.gallery.viewerHintZoomed',
                defaultMessage:
                  'Zoomed in. Scroll, pinch or double-click to zoom; drag to look around. ← → between images, Esc closes. On a phone, swipe.',
              })
            : intl.formatMessage({
                id: 'products.gallery.viewerHint',
                defaultMessage:
                  'Scroll, pinch or double-click to zoom. ← → between images, Esc closes. On a phone, swipe.',
              })}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <IconButton
            color="inherit"
            size="small"
            sx={controlSx}
            disabled={scale <= ZOOM_MIN}
            onClick={() => zoomTo(scale - ZOOM_STEP)}
            aria-label={intl.formatMessage({
              id: 'products.gallery.zoomOut',
              defaultMessage: 'Zoom out',
            })}
          >
            <Remove fontSize="small" />
          </IconButton>
          <Typography
            variant="body2"
            aria-live="polite"
            sx={{ minWidth: rem(48), textAlign: 'center' }}
          >
            {intl.formatNumber(scale, {
              style: 'percent',
              maximumFractionDigits: 0,
            })}
          </Typography>
          <IconButton
            color="inherit"
            size="small"
            sx={controlSx}
            disabled={scale >= ZOOM_MAX}
            onClick={() => zoomTo(scale + ZOOM_STEP)}
            aria-label={intl.formatMessage({
              id: 'products.gallery.zoomIn',
              defaultMessage: 'Zoom in',
            })}
          >
            <Add fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>
    </Dialog>
  );
}
