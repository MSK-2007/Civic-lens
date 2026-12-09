import type {
  AiProcessingStatus,
  AiRecommendationType,
  AiReviewStatus,
  ComplaintPriority,
  ComplaintRelationshipKind,
  ComplaintStatus,
  DepartmentCategory,
  DepartmentSlug,
  NotificationType,
  UserRole,
} from '@civiclens/types';

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          phone: string | null;
          avatar_url: string | null;
          role: UserRole;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          phone?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          email?: string;
          full_name?: string;
          phone?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      departments: {
        Row: {
          id: string;
          category: DepartmentCategory;
          slug: DepartmentSlug;
          name: string;
          code: string;
          description: string;
          sla_target_hours: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          category: DepartmentCategory;
          slug: DepartmentSlug;
          name: string;
          code: string;
          description: string;
          sla_target_hours: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          category?: DepartmentCategory;
          slug?: DepartmentSlug;
          name?: string;
          code?: string;
          description?: string;
          sla_target_hours?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_departments: {
        Row: {
          id: string;
          user_id: string;
          department_id: string;
          is_primary: boolean;
          is_active: boolean;
          assigned_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          department_id: string;
          is_primary?: boolean;
          is_active?: boolean;
          assigned_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          is_primary?: boolean;
          is_active?: boolean;
          assigned_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_departments_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_departments_department_id_fkey';
            columns: ['department_id'];
            isOneToOne: false;
            referencedRelation: 'departments';
            referencedColumns: ['id'];
          },
        ];
      };
      admin_audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          actor_role: UserRole | null;
          action: string;
          target_user_id: string | null;
          target_department_id: string | null;
          metadata: Json;
          ip_address: string | null;
          user_agent: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          actor_role?: UserRole | null;
          action: string;
          target_user_id?: string | null;
          target_department_id?: string | null;
          metadata?: Json;
          ip_address?: string | null;
          user_agent?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      user_security_events: {
        Row: {
          id: string;
          user_id: string;
          event_type: string;
          provider: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          event_type: string;
          provider?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: 'user_security_events_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      complaints: {
        Row: {
          id: string;
          reference_number: string;
          reporter_id: string;
          department_id: string;
          category: DepartmentCategory;
          title: string;
          description: string;
          status: ComplaintStatus;
          priority: ComplaintPriority;
          latitude: number;
          longitude: number;
          address: string | null;
          ward: string | null;
          current_assignee_id: string | null;
          sla_due_at: string;
          escalated_at: string | null;
          escalation_level: number;
          escalation_reason: string | null;
          resolved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          reference_number?: string;
          reporter_id: string;
          department_id: string;
          category: DepartmentCategory;
          title: string;
          description: string;
          status?: ComplaintStatus;
          priority?: ComplaintPriority;
          latitude: number;
          longitude: number;
          address?: string | null;
          ward?: string | null;
          current_assignee_id?: string | null;
          sla_due_at?: string;
          escalated_at?: string | null;
          escalation_level?: number;
          escalation_reason?: string | null;
          resolved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string;
          status?: ComplaintStatus;
          priority?: ComplaintPriority;
          latitude?: number;
          longitude?: number;
          address?: string | null;
          ward?: string | null;
          current_assignee_id?: string | null;
          escalated_at?: string | null;
          escalation_level?: number;
          escalation_reason?: string | null;
          resolved_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      complaint_assignments: {
        Row: {
          id: string;
          complaint_id: string;
          department_id: string;
          assignee_id: string;
          assigned_by: string;
          notes: string | null;
          is_active: boolean;
          assigned_at: string;
          unassigned_at: string | null;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          department_id: string;
          assignee_id: string;
          assigned_by: string;
          notes?: string | null;
          is_active?: boolean;
          assigned_at?: string;
          unassigned_at?: string | null;
        };
        Update: {
          notes?: string | null;
          is_active?: boolean;
          unassigned_at?: string | null;
        };
        Relationships: [];
      };
      complaint_attachments: {
        Row: {
          id: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket: string;
          storage_path: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          caption: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          uploaded_by: string;
          storage_bucket?: string;
          storage_path: string;
          original_filename: string;
          mime_type: string;
          size_bytes: number;
          caption?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      complaint_status_history: {
        Row: {
          id: string;
          complaint_id: string;
          from_status: ComplaintStatus | null;
          to_status: ComplaintStatus;
          changed_by: string;
          reason: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          from_status?: ComplaintStatus | null;
          to_status: ComplaintStatus;
          changed_by: string;
          reason?: string | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          complaint_id: string | null;
          type: NotificationType;
          title: string;
          body: string;
          metadata: Json;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          complaint_id?: string | null;
          type: NotificationType;
          title: string;
          body: string;
          metadata?: Json;
          is_read?: boolean;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
          read_at?: string | null;
        };
        Relationships: [];
      };
      complaint_embeddings: {
        Row: {
          complaint_id: string;
          embedding_model: string;
          embedding_version: string;
          dimensions: number;
          content_hash: string;
          embedding: string | null;
          status: AiProcessingStatus;
          attempt_count: number;
          last_error: string | null;
          metadata: Json;
          generated_at: string;
          updated_at: string;
        };
        Insert: {
          complaint_id: string;
          embedding_model: string;
          embedding_version?: string;
          dimensions?: number;
          content_hash: string;
          embedding?: string | null;
          status?: AiProcessingStatus;
          attempt_count?: number;
          last_error?: string | null;
          metadata?: Json;
          generated_at?: string;
          updated_at?: string;
        };
        Update: {
          embedding_model?: string;
          embedding_version?: string;
          dimensions?: number;
          content_hash?: string;
          embedding?: string | null;
          status?: AiProcessingStatus;
          attempt_count?: number;
          last_error?: string | null;
          metadata?: Json;
          generated_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_recommendations: {
        Row: {
          id: string;
          complaint_id: string;
          recommendation_type: AiRecommendationType;
          model_identifier: string;
          prompt_version: string;
          status: AiProcessingStatus;
          suggested_category: DepartmentCategory | null;
          suggested_department_id: string | null;
          suggested_priority: ComplaintPriority | null;
          priority_score: number | null;
          confidence: number | null;
          confidence_label: 'high' | 'moderate' | 'low' | null;
          explanation: string;
          supporting_evidence: Json;
          keywords: string[];
          requires_human_review: boolean;
          raw_structured_output: Json;
          review_status: AiReviewStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          override_reason: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          complaint_id: string;
          recommendation_type: AiRecommendationType;
          model_identifier: string;
          prompt_version?: string;
          status?: AiProcessingStatus;
          suggested_category?: DepartmentCategory | null;
          suggested_department_id?: string | null;
          suggested_priority?: ComplaintPriority | null;
          priority_score?: number | null;
          confidence?: number | null;
          confidence_label?: 'high' | 'moderate' | 'low' | null;
          explanation: string;
          supporting_evidence?: Json;
          keywords?: string[];
          requires_human_review?: boolean;
          raw_structured_output?: Json;
          review_status?: AiReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          override_reason?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          review_status?: AiReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          override_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      complaint_relationships: {
        Row: {
          id: string;
          source_complaint_id: string;
          target_complaint_id: string;
          relationship_kind: ComplaintRelationshipKind;
          similarity_score: number | null;
          distance_meters: number | null;
          explanation: string;
          model_identifier: string | null;
          review_status: AiReviewStatus;
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          source_complaint_id: string;
          target_complaint_id: string;
          relationship_kind: ComplaintRelationshipKind;
          similarity_score?: number | null;
          distance_meters?: number | null;
          explanation: string;
          model_identifier?: string | null;
          review_status?: AiReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          relationship_kind?: ComplaintRelationshipKind;
          review_status?: AiReviewStatus;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_administrator: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_active_department_officer: {
        Args: { dept_id: string };
        Returns: boolean;
      };
      bootstrap_first_administrator: {
        Args: { target_user_id: string; bootstrap_note?: string };
        Returns: Database['public']['Tables']['profiles']['Row'];
      };
      can_view_complaint: {
        Args: { target_complaint_id: string };
        Returns: boolean;
      };
      is_valid_complaint_status_transition: {
        Args: { p_from: ComplaintStatus; p_to: ComplaintStatus };
        Returns: boolean;
      };
      create_complaint_with_history: {
        Args: {
          p_category: DepartmentCategory;
          p_title: string;
          p_description: string;
          p_latitude: number;
          p_longitude: number;
          p_address?: string | null;
          p_ward?: string | null;
        };
        Returns: Database['public']['Tables']['complaints']['Row'];
      };
      assign_complaint_to_officer: {
        Args: {
          p_complaint_id: string;
          p_assignee_id: string;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_assignments']['Row'];
      };
      transition_complaint_status: {
        Args: {
          p_complaint_id: string;
          p_to_status: ComplaintStatus;
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['complaints']['Row'];
      };
      finalize_complaint_attachment: {
        Args: {
          p_attachment_id: string;
          p_complaint_id: string;
          p_storage_path: string;
          p_original_filename: string;
          p_mime_type: string;
          p_size_bytes: number;
          p_caption?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_attachments']['Row'];
      };
      cleanup_abandoned_complaint_uploads: {
        Args: { p_older_than?: string };
        Returns: number;
      };
      compute_complaint_sla_state: {
        Args: {
          p_status: ComplaintStatus;
          p_created_at: string;
          p_sla_due_at: string;
          p_resolved_at: string | null;
          p_updated_at: string;
          p_sla_target_hours?: number;
          p_now?: string;
        };
        Returns: string;
      };
      batch_assign_complaints: {
        Args: {
          p_complaint_ids: string[];
          p_assignee_id: string;
          p_notes?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_assignments']['Row'][];
      };
      escalate_complaint: {
        Args: {
          p_complaint_id: string;
          p_priority?: ComplaintPriority | null;
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['complaints']['Row'];
      };
      get_command_operational_metrics: {
        Args: { p_department_id?: string | null };
        Returns: Json;
      };
      get_department_officer_workloads: {
        Args: { p_department_id?: string | null };
        Returns: Json;
      };
      list_complaints_with_sla_filter: {
        Args: {
          p_scope?: string;
          p_department_id?: string | null;
          p_category?: DepartmentCategory | null;
          p_status?: string;
          p_priority?: string;
          p_sla_status?: string;
          p_escalated_only?: boolean;
          p_assigned_to_me?: boolean;
          p_unassigned_only?: boolean;
          p_date_from?: string | null;
          p_date_to?: string | null;
          p_search?: string | null;
          p_sort_by?: string;
          p_sort_order?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Array<
          Database['public']['Tables']['complaints']['Row'] & {
            sla_state: string;
            dept_name: string;
            dept_code: string;
            dept_slug: DepartmentSlug;
            dept_sla_target_hours: number;
            reporter_name: string;
            assignee_name: string | null;
            attachment_count: number;
            total_count: number;
          }
        >;
      };
      upsert_complaint_embedding: {
        Args: {
          p_complaint_id: string;
          p_embedding_model: string;
          p_embedding_version: string;
          p_content_hash: string;
          p_embedding?: string | null;
          p_status?: AiProcessingStatus;
          p_last_error?: string | null;
          p_metadata?: Json;
        };
        Returns: Database['public']['Tables']['complaint_embeddings']['Row'];
      };
      search_similar_complaints: {
        Args: {
          p_query_embedding: string;
          p_embedding_model: string;
          p_embedding_version?: string;
          p_exclude_complaint_id?: string | null;
          p_department_id?: string | null;
          p_latitude?: number | null;
          p_longitude?: number | null;
          p_similarity_threshold?: number;
          p_limit?: number;
        };
        Returns: Array<{
          complaint_id: string;
          reference_number: string;
          title: string;
          status: ComplaintStatus;
          priority: ComplaintPriority;
          department_id: string;
          department_code: string;
          department_name: string;
          category: DepartmentCategory;
          ward: string | null;
          created_at: string;
          similarity_score: number;
          distance_meters: number | null;
        }>;
      };
      record_ai_recommendation: {
        Args: {
          p_complaint_id: string;
          p_recommendation_type: AiRecommendationType;
          p_model_identifier: string;
          p_status?: AiProcessingStatus;
          p_suggested_category?: DepartmentCategory | null;
          p_suggested_department_id?: string | null;
          p_suggested_priority?: ComplaintPriority | null;
          p_priority_score?: number | null;
          p_confidence?: number | null;
          p_confidence_label?: 'high' | 'moderate' | 'low' | null;
          p_explanation?: string | null;
          p_supporting_evidence?: Json;
          p_keywords?: string[];
          p_requires_human_review?: boolean;
          p_raw_structured_output?: Json;
          p_error_message?: string | null;
        };
        Returns: Database['public']['Tables']['ai_recommendations']['Row'];
      };
      review_ai_recommendation: {
        Args: {
          p_recommendation_id: string;
          p_decision: AiReviewStatus;
          p_override_reason?: string | null;
          p_apply_priority?: boolean;
          p_override_priority?: ComplaintPriority | null;
        };
        Returns: Database['public']['Tables']['ai_recommendations']['Row'];
      };
      get_ai_governance_overview: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      upsert_complaint_relationship: {
        Args: {
          p_source_complaint_id: string;
          p_target_complaint_id: string;
          p_relationship_kind: ComplaintRelationshipKind;
          p_similarity_score?: number | null;
          p_distance_meters?: number | null;
          p_explanation?: string | null;
          p_model_identifier?: string | null;
          p_review_status?: AiReviewStatus;
          p_review_notes?: string | null;
        };
        Returns: Database['public']['Tables']['complaint_relationships']['Row'];
      };
    };
    Enums: {
      user_role: UserRole;
      department_category: DepartmentCategory;
      complaint_status: ComplaintStatus;
      complaint_priority: ComplaintPriority;
      notification_type: NotificationType;
      ai_recommendation_type: AiRecommendationType;
      ai_review_status: AiReviewStatus;
      ai_processing_status: AiProcessingStatus;
      complaint_relationship_type: ComplaintRelationshipKind;
    };
    CompositeTypes: Record<string, never>;
  };
}
