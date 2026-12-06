// Hand-written to match supabase/sql/*.sql (no CLI/project access from this
// environment to run `supabase gen types typescript`). Keep in sync with the
// migrations when the schema changes. Shaped the same way the real
// generator output is (Row/Insert/Update/Relationships per table, empty
// Views/Functions) so it's a drop-in replacement if real codegen is wired
// up later - postgrest-js's GenericTable/GenericSchema require exactly this
// shape, not just Row/Insert/Update, for the generic to resolve at all.
export type Database = {
  public: {
    Tables: {
      categories: {
        Row: {
          id: string;
          user_id: string;
          parent_id: string | null;
          name: string;
          created_at: string;
          archived_at: string | null;
          archived_from: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          parent_id?: string | null;
          name: string;
          created_at?: string;
          archived_at?: string | null;
          archived_from?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          parent_id?: string | null;
          name?: string;
          created_at?: string;
          archived_at?: string | null;
          archived_from?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'categories_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          id: string;
          user_id: string;
          category_id: string;
          amount: number;
          description: string | null;
          expense_date: string;
          created_at: string;
          receipt_photo_uri: string | null;
          recurring_expense_id: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          category_id: string;
          amount: number;
          description?: string | null;
          expense_date?: string;
          created_at?: string;
          receipt_photo_uri?: string | null;
          recurring_expense_id?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          category_id?: string;
          amount?: number;
          description?: string | null;
          expense_date?: string;
          created_at?: string;
          receipt_photo_uri?: string | null;
          recurring_expense_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_recurring_expense_id_fkey';
            columns: ['recurring_expense_id'];
            isOneToOne: false;
            referencedRelation: 'recurring_expenses';
            referencedColumns: ['id'];
          },
        ];
      };
      budgets: {
        Row: {
          id: string;
          user_id: string;
          category_id: string | null;
          period_kind: 'month' | 'all_time';
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          category_id?: string | null;
          period_kind?: 'month' | 'all_time';
          amount: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category_id?: string | null;
          period_kind?: 'month' | 'all_time';
          amount?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'budgets_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          display_name: string;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      category_invites: {
        Row: {
          id: string;
          category_id: string;
          inviter_id: string;
          invited_email: string;
          invited_user_id: string | null;
          status: 'pending' | 'accepted' | 'declined';
          created_at: string;
          responded_at: string | null;
          last_emailed_at: string | null;
        };
        Insert: {
          id?: string;
          category_id: string;
          inviter_id: string;
          invited_email: string;
          invited_user_id?: string | null;
          status?: 'pending' | 'accepted' | 'declined';
          created_at?: string;
          responded_at?: string | null;
          last_emailed_at?: string | null;
        };
        Update: {
          id?: string;
          category_id?: string;
          inviter_id?: string;
          invited_email?: string;
          invited_user_id?: string | null;
          status?: 'pending' | 'accepted' | 'declined';
          created_at?: string;
          responded_at?: string | null;
          last_emailed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'category_invites_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
      recurring_expenses: {
        Row: {
          id: string;
          user_id: string;
          category_id: string;
          amount: number;
          description: string | null;
          frequency: 'weekly' | 'monthly' | 'yearly';
          start_date: string;
          end_date: string | null;
          last_generated_date: string;
          created_at: string;
          anchor_date: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          category_id: string;
          amount: number;
          description?: string | null;
          frequency?: 'weekly' | 'monthly' | 'yearly';
          start_date: string;
          end_date?: string | null;
          last_generated_date: string;
          created_at?: string;
          anchor_date?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          category_id?: string;
          amount?: number;
          description?: string | null;
          frequency?: 'weekly' | 'monthly' | 'yearly';
          start_date?: string;
          end_date?: string | null;
          last_generated_date?: string;
          created_at?: string;
          anchor_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'recurring_expenses_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    // Only the functions the app itself calls over the API (020).
    Functions: {
      split_recurring_series: {
        Args: {
          p_series_id: string;
          p_edited_expense_id: string;
          p_category_id: string;
          p_amount: number;
          p_description: string | null;
          p_start_date: string;
        };
        Returns: string;
      };
    };
  };
};
