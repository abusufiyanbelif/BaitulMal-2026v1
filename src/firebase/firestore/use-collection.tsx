'use client';

import { useState, useEffect } from 'react';
import {
  Query,
  onSnapshot,
  DocumentData,
  FirestoreError,
  QuerySnapshot,
  CollectionReference,
} from 'firebase/firestore';
import { errorEmitter } from '../error-emitter';
import { FirestorePermissionError } from '../errors';

/** Utility type to add an 'id' field to a given type T. */
export type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useCollection hook.
 */
export interface UseCollectionResult<T> {
  data: WithId<T>[] | null;
  isLoading: boolean;
  error: FirestoreError | Error | null;
  forceRefetch: () => void;
}

/** Internal implementation of Query used for path resolution in errors. */
interface InternalQuery extends Query<DocumentData> {
  _query: {
    path: {
      canonicalString(): string;
    }
  }
}

/**
 * Real-time collection listener hook.
 * Uses relative imports to prevent circular dependency cycles with the aggregator.
 */
export function useCollection<T = any>(
    memoizedTargetRefOrQuery: ((CollectionReference<DocumentData> | Query<DocumentData>) & {__memo?: boolean})  | null | undefined,
): UseCollectionResult<T> {
  const [data, setData] = useState<WithId<T>[] | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<FirestoreError | Error | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!memoizedTargetRefOrQuery) {
      setData(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    let isMounted = true;
    let resolved = false;
    setIsLoading(true);
    setError(null);

    const timeoutId = setTimeout(() => {
      if (isMounted && !resolved) {
        console.warn(`[useCollection] Timeout reaching ${memoizedTargetRefOrQuery.type}. Stopping loading state.`);
        setIsLoading(false);
      }
    }, 10000);

    const unsubscribe = onSnapshot(
      memoizedTargetRefOrQuery,
      (snapshot: QuerySnapshot<DocumentData>) => {
        if (!isMounted) return;
        resolved = true;
        clearTimeout(timeoutId);
        const results: WithId<T>[] = [];
        snapshot.forEach(doc => {
          results.push({ ...(doc.data() as T), id: doc.id });
        });
        setData(results);
        setError(null);
        setIsLoading(false);
      },
      (err: FirestoreError) => {
        if (!isMounted) return;
        resolved = true;
        clearTimeout(timeoutId);
        if (err.code === 'permission-denied') {
          const path: string =
            memoizedTargetRefOrQuery.type === 'collection'
              ? (memoizedTargetRefOrQuery as CollectionReference).path
              : ((memoizedTargetRefOrQuery as unknown as InternalQuery)?._query?.path?.canonicalString?.() || 'query');

          const contextualError = new FirestorePermissionError({
            operation: 'list',
            path,
          });

          setError(contextualError);
          errorEmitter.emit('permission-error', contextualError);
        } else {
          setError(err);
          console.error('[useCollection Error]', err.code, err.message);
        }
        setData(null);
        setIsLoading(false);
      }
    );

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      try {
        unsubscribe();
      } catch (e) {
        console.warn('[useCollection] Unsubscribe cleanup skipped:', e);
      }
    };
  }, [memoizedTargetRefOrQuery, nonce]);

  return { 
    data, 
    isLoading, 
    error, 
    forceRefetch: () => setNonce(n => n + 1) 
  };
}