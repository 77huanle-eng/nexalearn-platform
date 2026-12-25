from typing import List, Optional, Dict, Any
from datetime import datetime
from sqlalchemy.orm import Session
from app.models.task import Task, TaskStatus
from app.models.tool import TaskStep, StepStatus


class TaskRepository:
    def __init__(self, db: Session):
        self.db = db

    def create_task(
        self,
        user_id: int,
        goal: str,
        deliverables: list,
        email_delivery: bool,
        recipient_email: Optional[str] = None,
    ) -> Task:
        task = Task(
            user_id=user_id,
            goal=goal,
            deliverables_config=deliverables,
            email_delivery=email_delivery,
            recipient_email=recipient_email,
            status=TaskStatus.PENDING,
        )
        self.db.add(task)
        self.db.commit()
        self.db.refresh(task)
        return task

    def get_task_by_id(self, task_id: int) -> Optional[Task]:
        return self.db.query(Task).filter(Task.id == task_id).first()

    def list_tasks(
        self,
        user_id: Optional[int] = None,
        status: Optional[TaskStatus] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> List[Task]:
        query = self.db.query(Task)
        if user_id:
            query = query.filter(Task.user_id == user_id)
        if status:
            query = query.filter(Task.status == status)
        return query.order_by(Task.created_at.desc()).offset(skip).limit(limit).all()

    def update_task_status(
        self,
        task_id: int,
        status: TaskStatus,
        error_message: Optional[str] = None,
    ) -> Optional[Task]:
        task = self.get_task_by_id(task_id)
        if task:
            task.status = status
            if error_message is not None:
                task.error_message = error_message
            self.db.commit()
            self.db.refresh(task)
        return task

    def add_steps(self, task_id: int, steps_data: List[Dict[str, Any]]) -> List[TaskStep]:
        created = []
        for item in steps_data:
            step = TaskStep(
                task_id=task_id,
                step_order=item["step_order"],
                name=item["name"],
                description=item.get("description"),
                tool_name=item["tool_name"],
                input_data=item.get("input_data"),
                status=StepStatus.PENDING,
            )
            self.db.add(step)
            created.append(step)
        self.db.commit()
        for s in created:
            self.db.refresh(s)
        return created

    def get_steps(self, task_id: int) -> List[TaskStep]:
        return (
            self.db.query(TaskStep)
            .filter(TaskStep.task_id == task_id)
            .order_by(TaskStep.step_order)
            .all()
        )

    def update_step_status(
        self,
        step_id: int,
        status: StepStatus,
        output_data: Optional[dict] = None,
        error_message: Optional[str] = None,
    ) -> Optional[TaskStep]:
        step = self.db.query(TaskStep).filter(TaskStep.id == step_id).first()
        if step:
            step.status = status
            if status == StepStatus.RUNNING:
                step.started_at = datetime.utcnow()
            elif status in (StepStatus.COMPLETED, StepStatus.FAILED):
                step.completed_at = datetime.utcnow()
            if output_data is not None:
                step.output_data = output_data
            if error_message is not None:
                step.error_message = error_message
            self.db.commit()
            self.db.refresh(step)
        return step